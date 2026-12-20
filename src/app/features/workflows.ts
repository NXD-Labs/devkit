import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { AppState } from '../core/state';
import { canTransfer, toolById, tools } from '../core/catalog';
import { executeWorkflow, makeStep, WorkflowStep } from '../core/workflow';
import { downloadText, readTextFile } from '../shared/browser';
import { IconComponent } from '../shared/icon';
import { ToolError } from '../tools/contracts';

@Component({ selector: 'dk-workflows', imports: [IconComponent], changeDetection: ChangeDetectionStrategy.OnPush, template: `
  <div class="page-heading"><span class="tool-icon"><dk-icon name="workflow" /></span><h1>DevKit Workflows</h1><p>{{ state.t('Encadena transformaciones locales y reutiliza su configuración.','Chain local transformations and reuse their configuration.') }}</p></div>
  <div class="settings-panel workflow-page">
    <label class="field"><span>{{ state.t('Entrada inicial','Initial input') }}</span><textarea class="workflow-input" [disabled]="busy()" [value]="input()" (input)="input.set($any($event.target).value); resetResults()" spellcheck="false"></textarea></label>
    <div class="workflow-steps">
      @for (step of steps(); track $index; let index = $index) {
        <section class="workflow-step">
          <header><h2>{{ index + 1 }}. {{ state.label(tool(step.toolId)!.name) }}</h2><div class="controls">
            <button type="button" class="icon-button" [disabled]="busy() || index === 0" (click)="move(index,index-1)" [attr.aria-label]="state.t('Mover arriba','Move up') + ' ' + (index+1)"><dk-icon name="arrow-up" /></button>
            <button type="button" class="icon-button" [disabled]="busy() || index === steps().length-1" (click)="move(index,index+1)" [attr.aria-label]="state.t('Mover abajo','Move down') + ' ' + (index+1)"><dk-icon name="arrow-down" /></button>
            <button type="button" class="icon-button" [disabled]="busy()" (click)="remove(index)" [attr.aria-label]="state.t('Eliminar paso','Remove step') + ' ' + (index+1)"><dk-icon name="trash-2" /></button>
          </div></header>
          <div class="controls">@for (option of step.definition.options ?? []; track option.key) {
            <label class="field"><span>{{ state.label(option.label) }}</span>
              @if (option.kind === 'select') { <select [disabled]="busy()" [value]="step.options[option.key]" (change)="optionValue(index,option.key,$any($event.target).value)">@for (item of option.items; track item[0]) { <option [value]="item[0]">{{ state.label(item[1]) }}</option> }</select> }
              @else { <input [type]="option.kind === 'number' ? 'number' : 'text'" [disabled]="busy()" [value]="step.options[option.key]" (input)="optionValue(index,option.key,$any($event.target).value)"> }
            </label>
          }</div>
          @if (step.definition.secondaryLabel) { <label class="field"><span>{{ state.label(step.definition.secondaryLabel) }}</span><textarea [disabled]="busy()" [value]="step.secondary" (input)="secondary(index,$any($event.target).value)"></textarea></label> }
          @if (outputs()[index] !== undefined) { <details><summary>{{ state.t('Resultado del paso','Step output') }}</summary><pre class="workflow-output" tabindex="0">{{ outputs()[index] }}</pre></details> }
        </section>
      }
    </div>
    <div class="controls workflow-actions"><label class="field"><span>{{ state.t('Añadir herramienta','Add tool') }}</span><select [disabled]="busy() || loading()" [value]="selected()" (change)="selected.set($any($event.target).value)"><option value="">{{ state.t('Selecciona una herramienta','Choose a tool') }}</option>@for (item of available(); track item.id) { <option [value]="item.id">{{ state.label(item.name) }}</option> }</select></label>
      <button type="button" class="button" [disabled]="busy() || loading() || !selected() || steps().length >= 10" (click)="add()">{{ state.t('Añadir paso','Add step') }}</button>
    </div>
    <div class="controls workflow-actions"><button class="button primary" type="button" [disabled]="busy() || !steps().length || loading()" (click)="run()"><dk-icon name="play" />{{ state.t('Ejecutar workflow','Run workflow') }}</button><button type="button" class="button" [disabled]="!busy()" (click)="cancel()">{{ state.t('Cancelar','Cancel') }}</button>
      <input type="file" hidden #importer accept=".json,application/json" (change)="importSteps($event)"><button type="button" class="button" [disabled]="busy() || loading()" (click)="importer.click()"><dk-icon name="upload" />{{ state.t('Importar definición','Import definition') }}</button><button type="button" class="button" [disabled]="busy() || !steps().length" (click)="exportSteps()"><dk-icon name="download" />{{ state.t('Exportar definición','Export definition') }}</button>
    </div>
    <p role="status" [class.error-text]="failed()">{{ message() }}</p>
    @if (final() !== null) { <h2>{{ state.t('Resultado final','Final output') }}</h2><pre class="workflow-output" tabindex="0">{{ final() }}</pre><button class="button" type="button" (click)="download()"><dk-icon name="download" />{{ state.t('Descargar resultado','Download output') }}</button> }
    <p>{{ state.t('Los resultados y la entrada inicial permanecen en memoria. Una definición exportada incluye las opciones y valores secundarios de los pasos.','Outputs and initial input stay in memory. An exported definition includes step options and secondary values.') }}</p>
  </div>` })
export class WorkflowsComponent {
  readonly state = inject(AppState);
  readonly tool = toolById;
  readonly steps = signal<WorkflowStep[]>([]);
  readonly selected = signal('');
  readonly input = signal('');
  readonly outputs = signal<string[]>([]);
  readonly final = signal<string|null>(null);
  readonly busy = signal(false);
  readonly loading = signal(false);
  readonly message = signal('');
  readonly failed = signal(false);
  private controller?: AbortController;
  readonly available = computed(() => {
    const last = this.steps().at(-1);
    return tools.filter(tool => tool.workflow && (!last || canTransfer(toolById(last.toolId)!.output, tool)));
  });
  constructor() { inject(DestroyRef).onDestroy(() => this.controller?.abort()); }
  resetResults() { this.outputs.set([]); this.final.set(null); this.message.set(''); this.failed.set(false); }
  private report(error: unknown) { this.failed.set(true); this.message.set(error instanceof ToolError ? this.state.label(error.label) : this.state.t('No se pudo completar el workflow.','Could not complete the workflow.')); }
  async add() {
    const id = this.selected();
    if (!this.available().some(tool => tool.id === id)) return;
    this.loading.set(true);
    try { const step = await makeStep(id); this.steps.update(steps => [...steps,step]); this.selected.set(''); this.resetResults(); }
    catch (error) { this.report(error); } finally { this.loading.set(false); }
  }
  remove(index: number) { this.steps.update(steps => steps.filter((_,i)=>i!==index)); this.selected.set(''); this.resetResults(); }
  move(from: number,to: number) { this.steps.update(steps => { const next = [...steps]; const [step] = next.splice(from,1); next.splice(to,0,step); return next; }); this.selected.set(''); this.resetResults(); }
  optionValue(index: number,key: string,value: string) { this.steps.update(steps => steps.map((step,i)=>i===index?{...step,options:{...step.options,[key]:value}}:step)); this.resetResults(); }
  secondary(index: number, value: string) { this.steps.update(steps => steps.map((step,i)=>i===index?{...step,secondary:value}:step)); this.resetResults(); }
  async run() {
    this.resetResults(); const controller = this.controller = new AbortController(); this.busy.set(true);
    try { const output = await executeWorkflow(this.input(),this.steps(),controller.signal,(index,result)=>{ this.outputs.update(values=>[...values,result.text]); this.message.set(this.state.t(`Paso ${index+1} completado.`,`Step ${index+1} complete.`)); }); if (!controller.signal.aborted) this.final.set(output); }
    catch (error) { if (!controller.signal.aborted) this.report(error); }
    finally { this.busy.set(false); }
  }
  cancel() { this.controller?.abort(); this.message.set(this.state.t('Workflow cancelado.','Workflow cancelled.')); }
  exportSteps() { downloadText(JSON.stringify({version:1,steps:this.steps().map(({toolId,options,secondary})=>({toolId,options,secondary}))},null,2),'devkit-workflow.json','application/json'); }
  async importSteps(event: Event) {
    const target = event.target as HTMLInputElement; const file = target.files?.[0]; target.value=''; if (!file) return;
    this.loading.set(true);
    try { const config=JSON.parse(await readTextFile(file)); if (config.version!==1 || !Array.isArray(config.steps) || !config.steps.length || config.steps.length>10) throw Error();
      const steps=await Promise.all(config.steps.map((step: {toolId:string})=>makeStep(step.toolId,step))); this.steps.set(steps); this.selected.set(''); this.resetResults(); }
    catch (error) { this.report(error); } finally { this.loading.set(false); }
  }
  download() { if (this.final() !== null) downloadText(this.final()!,'workflow-result.txt'); }
}
