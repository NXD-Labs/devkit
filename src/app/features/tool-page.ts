import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, SecurityContext, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormRecord, ReactiveFormsModule } from '@angular/forms';
import { DomSanitizer } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest, map } from 'rxjs';
import { canTransfer, categoryById, Localized, Tool, toolById, tools } from '../core/catalog';
import { AppState } from '../core/state';
import { createQrPng, downloadBlob, downloadText, maxFileBytes, readTextFile } from '../shared/browser';
import { IconComponent } from '../shared/icon';
import { CodeEditorComponent } from '../shared/code-editor';
import { ToolDefinition, ToolError, ToolResult } from '../tools/contracts';
import { loadTool } from '../tools/load-tool';

@Component({
  selector: 'dk-tool-page',
  imports: [IconComponent, RouterLink, ReactiveFormsModule, CodeEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tool-page.html',
})
export class ToolPageComponent {
  readonly state = inject(AppState);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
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
  readonly divide = computed(() => this.state.prefs().panelSplit);
  readonly preview = signal(true);
  readonly input = new FormControl('', { nonNullable: true });
  readonly secondary = new FormControl('', { nonNullable: true });
  readonly file = signal<File | null>(null);
  readonly transferTarget = signal('');
  readonly transferTargets = computed(() => this.tool() ? tools.filter(target => canTransfer(this.tool()!.output, target)) : []);
  readonly editorLanguage = computed(() => {
    const tool = this.tool();
    if (tool?.id === 'sql-format' || tool?.id === 'sqlite') return 'sql';
    if (tool?.id === 'yaml-json' || tool?.id === 'openapi') return 'yaml';
    if (tool?.id === 'color') return 'css';
    if (tool?.input === 'json') return 'json';
    if (tool?.input === 'markdown') return 'markdown';
    return 'text';
  });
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
        const transferred = this.state.consumeInput(tool.id);
        if (transferred !== undefined) this.input.setValue(transferred);
        else if (params.example) { this.example(); if (!definition.manualRun && !definition.file?.required) void this.run(); }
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
    this.transferTarget.set('');
  }
  clear() {
    this.edited();
    this.input.reset('');
    this.secondary.reset('');
    this.file.set(null);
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
    if (definition.file?.required && !this.file()) {
      this.error.set(['Selecciona un archivo.', 'Select a file.']);
      return;
    }
    if ([this.input.value, this.secondary.value].some(text => new Blob([text]).size > maxFileBytes)) {
      this.error.set(['Cada entrada puede ocupar hasta 1 MiB.', 'Each input can use up to 1 MiB.']);
      return;
    }
    const controller = this.controller = new AbortController();
    const request = { input: this.input.value, secondary: this.secondary.value, options: this.options.getRawValue(), file: this.file() ?? undefined };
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

  selectBinary(event: Event) {
    const control = event.target as HTMLInputElement;
    const file = control.files?.[0];
    control.value = '';
    if (!file) return;
    this.edited();
    this.file.set(null);
    if (file.size > (this.definition()?.file?.maxBytes ?? 0)) {
      this.error.set(['El archivo supera el límite de tamaño de esta herramienta.', 'The file exceeds this tool’s size limit.']);
      return;
    }
    this.file.set(file);
  }

  removeBinary() { this.edited(); this.file.set(null); }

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
      downloadBlob(await createQrPng(output.qrModules, output.pngSize), 'codigo-qr.png');
    } catch {
      if (this.output() === output) {
        this.error.set(['No se pudo descargar el código QR en PNG.', 'Could not download the QR code as PNG.']);
      }
    }
  }

  downloadBinary() {
    const binary = this.output()?.binary;
    if (binary) downloadBlob(binary.blob, binary.filename);
  }

  async sendOutput() {
    const id = this.transferTarget();
    const output = this.output();
    const target = this.transferTargets().find(tool => tool.id === id);
    if (!target || !output) return;
    if (new Blob([output.text]).size > maxFileBytes) { this.error.set(['El resultado supera el límite de entrada.', 'Output exceeds the input limit.']); return; }
    if (id === this.tool()?.id) {
      if (this.input.value && !window.confirm(this.state.t('¿Reemplazar la entrada actual con este resultado?', 'Replace the current input with this output?'))) return;
      const text = output.text;
      this.edited(); this.input.setValue(text);
    } else {
      this.state.sendInput(id, output.text);
      if (!await this.router.navigateByUrl(target.route)) this.state.consumeInput(id);
    }
  }

  navigateExampleColor(event: Event) {
    this.edited();
    this.input.setValue((event.target as HTMLInputElement).value);
    void this.run();
  }

  toggleFavorite(tool: Tool) { this.state.toggleFavorite(tool.id); }
}
