import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { availableCategories, categoryById, searchTools, Tool, toolById, tools } from '../core/catalog';
import { AppState } from '../core/state';
import { IconComponent } from '../shared/icon';

@Component({
  selector: 'dk-tool-card',
  imports: [IconComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="tool-card" [attr.data-category]="tool().category">
      <a class="card-link" [routerLink]="tool().route">
        <span class="tool-icon"><dk-icon [name]="tool().icon" /></span>
        <h3>{{ state.label(tool().name) }}</h3>
        <p>{{ state.label(tool().description) }}</p>
      </a>
      <button class="icon-button star-action" type="button" [class.starred]="favorite()" [attr.aria-pressed]="favorite()"
        [attr.aria-label]="favoriteLabel()" [title]="favoriteLabel()" (click)="state.toggleFavorite(tool().id)"><dk-icon name="star" /></button>
    </article>
  `,
})
export class ToolCardComponent {
  readonly state = inject(AppState);
  readonly tool = input.required<Tool>();
  readonly favorite = computed(() => this.state.prefs().favorites.includes(this.tool().id));
  readonly favoriteLabel = computed(() => (this.favorite()
    ? this.state.t('Quitar de favoritos', 'Remove from favorites')
    : this.state.t('Añadir a favoritos', 'Add to favorites')) + ' · ' + this.state.label(this.tool().name));
}

@Component({
  selector: 'dk-dashboard',
  imports: [IconComponent, RouterLink, ToolCardComponent, CdkDropList, CdkDrag, CdkDragHandle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard.html',
})
export class DashboardComponent {
  readonly state = inject(AppState);
  readonly route = inject(ActivatedRoute);
  readonly category = toSignal(this.route.paramMap.pipe(map(params => categoryById(params.get('category') ?? ''))));
  readonly page = this.route.snapshot.routeConfig?.path ?? '';
  readonly query = signal('');
  readonly filter = signal('');
  readonly categories = availableCategories;
  readonly total = tools.length;
  readonly favorites = computed(() => this.state.prefs().favorites.flatMap(id => toolById(id) ?? []));
  readonly recents = computed(() => this.state.recent().flatMap(entry => {
    const tool = toolById(entry.id);
    return tool ? [{ ...entry, tool }] : [];
  }));
  readonly visible = computed(() => {
    if (this.page === 'category/:category' && !this.category()) return [];
    const category = this.category()?.id ?? this.filter();
    return searchTools(this.query()).filter(tool => !category || tool.category === category);
  });
  readonly groups = computed(() => this.categories.map(category => ({ category, tools: this.visible().filter(tool => tool.category === category.id) })).filter(group => group.tools.length));
  readonly confirmClear = signal(false);
  readonly title = computed(() => this.category() ? this.state.label(this.category()!.label)
    : this.page === 'favorites' ? this.state.t('Favoritos', 'Favorites') : this.state.t('Recientes', 'Recent'));

  private readonly catalog = viewChild<ElementRef<HTMLElement>>('catalog');

  explore(event: MouseEvent) {
    event.preventDefault();
    const catalog = this.catalog()?.nativeElement;
    catalog?.scrollIntoView({ block: 'start' });
    catalog?.focus({ preventScroll: true });
  }

  resetFilters() { this.query.set(''); this.filter.set(''); }

  drop(event: CdkDragDrop<Tool[]>) { this.state.moveFavorite(event.previousIndex, event.currentIndex); }
  stamp(value: number) {
    return new Intl.DateTimeFormat(this.state.language(), { dateStyle: 'medium', timeStyle: 'short' }).format(value);
  }
}
