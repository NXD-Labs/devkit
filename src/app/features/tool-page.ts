import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, SecurityContext, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormRecord, ReactiveFormsModule } from '@angular/forms';
import { DomSanitizer } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { combineLatest, map } from 'rxjs';
import { categoryById, Localized, Tool, toolById, tools } from '../core/catalog';
import { AppState } from '../core/state';
import { createQrPng, downloadBlob, downloadText, maxFileBytes, readTextFile } from '../shared/browser';
import { IconComponent } from '../shared/icon';
import { ToolDefinition, ToolError, ToolResult } from '../tools/contracts';
import { loadTool } from '../tools/load-tool';

@Component({
  selector: 'dk-tool-page',
  imports: [IconComponent, RouterLink, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tool-page.html',
})
export class ToolPageComponent {
  readonly state = inject(AppState);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(combineLatest([this.route.paramMap, this.route.queryParamMap]).pipe(
    map(([path, query]) => ({ id: path.get('id') ?? '', example: query.has('example') })),
  ));
  readonly tool = computed(() => toolById(this.params()?.id ?? ''));
  readonly category = computed(() => categoryById(this.tool()?.category ?? 'data-formats'));
  readonly related = computed(() => tools.filter(item => item.category === this.tool()?.category && item !== this.tool()).slice(0, 3));
  readonly favorite = computed(() => this.state.prefs().favorites.includes(this.tool()?.id ?? ''));
  readonly definition = signal<ToolDefinition | null>(null);
  readonly output = signal<ToolResult | null>(null);
  readonly error = signal<Localized | null>(null);
  readonly feedback = signal<Localized | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly divide = signal(50);
  readonly preview = signal(true);
  readonly input = new FormControl('', { nonNullable: true });
  readonly secondary = new FormControl('', { nonNullable: true });
  readonly options = new FormRecord<FormControl<string>>({});
  readonly svgPreview = computed(() => {
    const output = this.output();
    return output ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(output.text) : '';
  });
  private controller?: AbortController;
  private importRevision = 0;
  readonly tokens = computed(() => {
    const output = this.output()?.text ?? '';
    if (this.tool()?.output !== 'json' || output.length > 40_000) return [{ text: output, color: '' }];
    const pattern = /("(?:\\.|[^"\\])*"(?:\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;
    return output.split(pattern).map((text, index) => ({
      text,
      color: index % 2 === 0 ? '' : text[0] === '"' ? text.endsWith(':') ? 'token-key' : 'token-string' : 'token-number',
    }));
  });

  constructor() {
    let lastId = '';
    effect(onCleanup => {
      const params = this.params();
      const tool = this.tool();
      if (!params || !tool) {
        this.clear();
        return;
      }
      let current = true;
      onCleanup(() => { current = false; this.controller?.abort(); });
      if (tool.id !== lastId) {
        lastId = tool.id;
        untracked(() => this.state.record(tool.id));
      }
      this.definition.set(null);
      this.loading.set(true);
      this.clear();
      void loadTool(tool).then(definition => {
        if (!current) return;
        this.configure(definition);
        this.definition.set(definition);
        if (params.example) { this.example(); void this.run(); }
      }).catch(() => {
        if (current) this.error.set(['No se pudo cargar la herramienta.', 'Could not load the tool.']);
      }).finally(() => { if (current) this.loading.set(false); });
    });
    inject(DestroyRef).onDestroy(() => { this.controller?.abort(); this.importRevision++; });
  }

  private configure(definition: ToolDefinition) {
    for (const key of Object.keys(this.options.controls)) this.options.removeControl(key);
    for (const option of definition.options ?? []) {
      const value = option.key === 'indent' ? String(this.state.prefs().indent) : option.initial;
      this.options.addControl(option.key, new FormControl(value, { nonNullable: true }));
    }
  }

  edited() {
    this.importRevision++;
    this.controller?.abort();
    this.busy.set(false);
    this.error.set(null);
    this.output.set(null);
    this.feedback.set(null);
  }
  clear() {
    this.edited();
    this.input.reset('');
    this.secondary.reset('');
  }
  example() {
    const definition = this.definition();
    if (!definition) return;
    this.edited();
    this.configure(definition);
    this.input.setValue(definition.example);
    this.secondary.setValue(definition.exampleSecondary ?? '');
  }
  shortcut(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      void this.run();
    }
  }

  async run() {
    const definition = this.definition();
    if (!definition || this.busy()) return;
    this.error.set(null);
    this.feedback.set(null);
    if ([this.input.value, this.secondary.value].some(text => new Blob([text]).size > maxFileBytes)) {
      this.error.set(['Cada entrada puede ocupar hasta 1 MiB.', 'Each input can use up to 1 MiB.']);
      return;
    }
    const controller = this.controller = new AbortController();
    const request = { input: this.input.value, secondary: this.secondary.value, options: this.options.getRawValue() };
    this.busy.set(true);
    try {
      const output = await definition.run(request, controller.signal);
      if (controller.signal.aborted) return;
      if (this.tool()?.output === 'html') {
        output.text = this.sanitizer.sanitize(SecurityContext.HTML, output.text) ?? '';
      }
      this.output.set(output);
    } catch (error) {
      if (!controller.signal.aborted) {
        this.output.set(null);
        this.error.set(error instanceof ToolError ? error.label : ['No se pudo procesar la entrada.', 'Could not process the input.']);
      }
    } finally {
      if (this.controller === controller) this.busy.set(false);
    }
  }

  async importFile(event: Event, target = this.input) {
    const control = event.target as HTMLInputElement;
    const file = control.files?.[0];
    control.value = '';
    if (!file) return;
    this.edited();
    const revision = this.importRevision;
    try {
      const text = await readTextFile(file);
      if (revision === this.importRevision) target.setValue(text);
    } catch (error) {
      if (revision !== this.importRevision) return;
      this.error.set(error instanceof Error && error.message === 'size'
        ? ['El archivo supera 1 MiB.', 'The file exceeds 1 MiB.']
        : ['Selecciona un archivo de texto UTF-8 válido.', 'Choose a valid UTF-8 text file.']);
    }
  }

  async copy() {
    const output = this.output();
    const tool = this.tool();
    if (!output) return;
    try {
      await navigator.clipboard.writeText(output.text);
      if (this.output() === output && this.tool() === tool) this.feedback.set(['Resultado copiado.', 'Result copied.']);
    } catch {
      if (this.output() === output && this.tool() === tool) this.feedback.set(['El navegador bloqueó el portapapeles.', 'The browser blocked clipboard access.']);
    }
  }

  download() {
    const output = this.output();
    const filename = output?.filename ?? this.definition()?.filename;
    if (output && filename) {
      const extension = filename.split('.').at(-1);
      const mime = extension === 'svg' ? 'image/svg+xml;charset=utf-8'
        : extension === 'json' ? 'application/json;charset=utf-8'
        : extension === 'html' ? 'text/html;charset=utf-8'
        : extension === 'csv' ? 'text/csv;charset=utf-8'
        : extension === 'tsv' ? 'text/tab-separated-values;charset=utf-8' : undefined;
      downloadText(output.text, filename, mime);
    }
  }

  async downloadPng() {
    const output = this.output();
    if (!output?.qrModules) return;
    this.error.set(null);
    try {
      downloadBlob(await createQrPng(output.qrModules), 'codigo-qr.png');
    } catch {
      if (this.output() === output) {
        this.error.set(['No se pudo descargar el código QR en PNG.', 'Could not download the QR code as PNG.']);
      }
    }
  }

  navigateExampleColor(event: Event) {
    this.edited();
    this.input.setValue((event.target as HTMLInputElement).value);
    void this.run();
  }

  toggleFavorite(tool: Tool) { this.state.toggleFavorite(tool.id); }
}
