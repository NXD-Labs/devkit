import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { AppState } from '../core/state';
import type { EditorView } from 'codemirror';

@Component({ selector: 'dk-code-editor', imports: [ReactiveFormsModule], changeDetection: ChangeDetectionStrategy.OnPush, template: `
  <div #host class="code-editor-host" [class.editor-hidden]="!ready()"></div>
  @if (!ready()) { <textarea [id]="editorId()" [formControl]="control()" [attr.aria-label]="label()" (input)="edited.emit()" spellcheck="false"></textarea> }
` })
export class CodeEditorComponent {
  readonly state = inject(AppState);
  readonly control = input.required<FormControl<string>>();
  readonly label = input.required<string>();
  readonly editorId = input.required<string>();
  readonly language = input('text');
  readonly edited = output<void>();
  readonly ready = signal(false);
  private readonly host = viewChild<ElementRef<HTMLElement>>('host');

  constructor() {
    effect(onCleanup => {
      const parent = this.host()?.nativeElement;
      if (!parent) return;
      const control = this.control(); const label = this.label(); const id = this.editorId(); const language = this.language(); const theme = this.state.theme();
      let disposed = false; let view: EditorView | undefined;
      const subscription = control.valueChanges.subscribe(value => {
        if (view && view.state.doc.toString() !== value) view.dispatch({ changes: { from:0, to:view.state.doc.length, insert:value } });
      });
      onCleanup(() => { disposed = true; subscription.unsubscribe(); view?.destroy(); this.ready.set(false); });
      void (async () => {
        try {
          const { EditorView, basicSetup } = await import('codemirror');
          const colorTheme = theme === 'dark' ? (await import('@codemirror/theme-one-dark')).oneDark : [];
          const syntax = language === 'json' ? (await import('@codemirror/lang-json')).json()
            : language === 'sql' ? (await import('@codemirror/lang-sql')).sql()
            : language === 'yaml' ? (await import('@codemirror/lang-yaml')).yaml()
            : language === 'markdown' ? (await import('@codemirror/lang-markdown')).markdown()
            : language === 'css' ? (await import('@codemirror/lang-css')).css() : [];
          if (disposed) return;
          view = new EditorView({ doc: control.value, parent, extensions: [basicSetup, syntax, colorTheme, EditorView.lineWrapping,
            EditorView.contentAttributes.of({ id, 'aria-label': label, spellcheck: 'false' }),
            EditorView.theme({ '&': { backgroundColor: 'var(--bg)', color:'var(--text)', minHeight:'175px' }, '.cm-scroller': { fontFamily:'JetBrains Mono Variable, monospace', fontSize:'var(--editor-size)', overflow:'auto', maxHeight:'550px' }, '.cm-gutters': { backgroundColor:'var(--panel)', color:'var(--quiet)', border:'none' }, '.cm-activeLine': { backgroundColor:'var(--surface)' } }, { dark: theme === 'dark' }),
            EditorView.updateListener.of(update => { if (!update.docChanged) return; const value=update.state.doc.toString(); if (control.value!==value) { control.setValue(value); this.edited.emit(); } }),
          ] });
          this.ready.set(true);
        } catch { /* The native editor remains available. */ }
      })();
    });
  }
}
