import type { FoliateView } from '@/types/view';

/** Grey left on each side of a page, in page pixels, so pages read as cards. */
const PAGE_GAP = 8;
/** Pages drawn as cards on each side of the one in the middle. */
const CARD_REACH = 3;

type Renderer = FoliateView['renderer'];
export type SkimPosition = { scale: number; y: number };

const GUARDED = ['goTo', 'next', 'prev', 'scrollToAnchor'] as const;
type Navigations = Record<(typeof GUARDED)[number], (...args: unknown[]) => unknown>;

/**
 * Shows an open book's own pages small and side by side, to flick through.
 *
 * The paginator lays the loaded sections out as one strip of pages behind a
 * page-wide window (`#container`) and scrolls it. The stage takes the window's
 * clipping away, shrinks the view and moves the strip with a transform, so the
 * neighbouring pages show without anything being laid out or drawn twice.
 *
 * The paginator measures the page it is on in unscaled pixels, so meanwhile it
 * may not notice: its scroll position reads as where it left off, and what it
 * would report is held back. `commit` puts the real layout back for the length
 * of one call, lets it turn to the page in the middle, and shrinks it again.
 */
export class SkimStage {
  #view: FoliateView;
  #renderer: Renderer;
  #top: HTMLElement;
  #container: HTMLElement;
  #background: HTMLElement;
  #cards: HTMLElement;
  #sign: 1 | -1;
  #width: number;
  #left: number;
  #page: number;
  /** The page the paginator last turned to. */
  #landed: number;
  #scrollPosition: number;
  #position: SkimPosition = { scale: 1, y: 0 };
  #turning: Promise<unknown> | null = null;
  #on = false;
  #onNavigate: () => void;
  #listeners = new Set<() => void>();
  /** The section in the middle and the page it starts on, to notice pages added before it. */
  #anchor: { section: HTMLElement; start: number } | null = null;
  #sections = new MutationObserver(() => this.#keepPlace());

  /** `onNavigate` runs just before anything else moves the book; it must end the stage. */
  static open(view: FoliateView, onNavigate: () => void): SkimStage | null {
    const { renderer } = view;
    const root = renderer.shadowRoot;
    const [top, container, background] = ['top', 'container', 'background'].map(
      (id) => root?.getElementById(id) ?? null,
    );
    if (!top || !container || !background || renderer.scrolled) return null;
    if (container.classList.contains('vertical') || !container.clientWidth) return null;
    return new SkimStage(view, top, container, background, onNavigate);
  }

  private constructor(
    view: FoliateView,
    top: HTMLElement,
    container: HTMLElement,
    background: HTMLElement,
    onNavigate: () => void,
  ) {
    this.#view = view;
    this.#renderer = view.renderer;
    this.#top = top;
    this.#container = container;
    this.#background = background;
    this.#onNavigate = onNavigate;
    this.#width = container.getBoundingClientRect().width;
    this.#left = container.offsetLeft;
    this.#sign = getComputedStyle(container).direction === 'rtl' ? -1 : 1;
    this.#scrollPosition = container.scrollLeft;
    this.#page = this.#landed = Math.round(Math.abs(container.scrollLeft) / this.#width);
    this.#cards = document.createElement('div');
    this.#cards.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    this.#enter();
  }

  /** The page in the middle, counted from the start of the loaded pages; a fraction between two. */
  get page() {
    return this.#page;
  }

  get pageWidth() {
    return this.#width * this.#position.scale;
  }

  get position() {
    return this.#position;
  }

  /** Resolves once the paginator takes another turn or jump. */
  get settled(): Promise<unknown> {
    return this.#turning ?? Promise.resolve();
  }

  /** Which way the pages go on: 1 to the right, -1 to the left. */
  get direction() {
    return this.#sign;
  }

  get pageCount() {
    let size = 0;
    for (const child of this.#container.children) size += (child as HTMLElement).offsetWidth;
    return Math.max(1, Math.ceil(size / this.#width - 0.01));
  }

  /** How far into the book the page in the middle is (0..1), before the paginator turns to it. */
  get fraction(): number | null {
    const sections = this.#view.getSectionFractions();
    const page = Math.max(0, Math.round(this.#page));
    for (const { doc, index } of this.#renderer.getContents()) {
      const frame = doc.defaultView?.frameElement;
      const section = [...this.#container.children].find((el) => el.contains(frame ?? null));
      if (!(section instanceof HTMLElement) || index === undefined) continue;
      const pages = section.offsetWidth / this.#width;
      const inside = page - this.#startOf(section);
      if (inside < -0.01 || inside >= pages) continue;
      const from = sections[index] ?? 0;
      return from + ((sections[index + 1] ?? 1) - from) * (inside / pages);
    }
    return null;
  }

  /** Calls back whenever another page comes to the middle. */
  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  moveTo(page: number) {
    const changed = Math.round(page) !== Math.round(this.#page);
    this.#page = page;
    if (changed) for (const listener of this.#listeners) listener();
    if (!this.#on) return;
    this.#rememberPlace();
    this.#draw();
  }

  #startOf(section: HTMLElement) {
    return Math.abs(section.offsetLeft - this.#container.offsetLeft) / this.#width;
  }

  #rememberPlace() {
    const sections = [...this.#container.children] as HTMLElement[];
    const section =
      sections.findLast((el) => this.#startOf(el) <= this.#page + 0.01) ?? sections[0];
    this.#anchor = section ? { section, start: this.#startOf(section) } : null;
  }

  // A section that loads before the ones on show pushes them along.
  #keepPlace = () => {
    if (!this.#anchor?.section.isConnected) return;
    const start = this.#startOf(this.#anchor.section);
    const added = Math.round(start - this.#anchor.start);
    if (added) {
      this.#anchor.start = start;
      this.#page += added;
      this.#landed += added;
      this.#scrollPosition += added * this.#width * this.#sign;
    }
    delete this.#cards.dataset['range'];
    this.#draw();
  };

  /** `scale` 1 is the page as it is read. */
  resize(position: SkimPosition) {
    this.#position = position;
    if (this.#on) this.#place();
  }

  /** Makes the page in the middle the reading position. */
  commit() {
    if (!this.#on) return;
    this.moveTo(Math.round(this.#page));
    if (this.#page === this.#landed) return;
    this.#leave();
    this.#turn();
    this.#enter();
  }

  /** Gives the view back to the paginator, on the page in the middle. */
  close() {
    if (!this.#on) return;
    this.#page = Math.round(this.#page);
    this.#leave();
    if (this.#page !== this.#landed) this.#turn();
  }

  // Turning is what makes the paginator take a page as read: it reports the
  // place and loads what comes next. Without the animation it does so before
  // the call returns, and nothing is painted in between.
  #turn() {
    const renderer = this.#renderer;
    const page = this.#page;
    if (this.#turning) {
      // It takes no turn right after another one.
      this.#scrollTo(page);
      void this.#turning.then(() => {
        if (!this.#on && page === this.#page) this.#turn();
      });
      return;
    }
    const animated = renderer.hasAttribute('animated');
    renderer.removeAttribute('animated');
    this.#scrollTo(page > 0 ? page - 1 : 1);
    const turning = Promise.resolve(page > 0 ? renderer.next() : renderer.prev()).finally(() => {
      if (this.#turning === turning) this.#turning = null;
    });
    this.#turning = turning;
    if (animated) renderer.setAttribute('animated', '');
    this.#landed = page;
    // The paginator loads ahead when it is scrolled; the browser's own event
    // comes later, when the stage is up again.
    this.#container.dispatchEvent(new Event('scroll'));
  }

  #scrollTo(page: number) {
    this.#container.scrollLeft = page * this.#width * this.#sign;
  }

  #enter() {
    this.#on = true;
    this.#scrollPosition = this.#container.scrollLeft;
    this.#renderer.shadowRoot!.addEventListener('scroll', stop, true);
    (this.#renderer as EventTarget).addEventListener('relocate', stop, true);
    Object.defineProperty(this.#container, 'scrollLeft', {
      configurable: true,
      get: () => this.#scrollPosition,
      set: () => {},
    });
    const navigations = this.#renderer as unknown as Navigations;
    for (const name of GUARDED) {
      Object.defineProperty(navigations, name, {
        configurable: true,
        value: (...args: unknown[]) => {
          this.#onNavigate();
          return navigations[name](...args);
        },
      });
    }
    for (const el of [this.#view, this.#renderer, this.#top, this.#container])
      el.style.overflow = 'visible';
    this.#background.style.visibility = 'hidden';
    this.#top.insertBefore(this.#cards, this.#container);
    this.#sections.observe(this.#container, { childList: true });
    this.#renderer.addEventListener('stabilized', this.#keepPlace);
    this.#rememberPlace();
    this.#place();
    this.#draw();
  }

  #leave() {
    this.#on = false;
    this.#sections.disconnect();
    this.#renderer.removeEventListener('stabilized', this.#keepPlace);
    for (const name of GUARDED) Reflect.deleteProperty(this.#renderer, name);
    for (const el of [this.#view, this.#renderer, this.#top, this.#container])
      el.style.overflow = '';
    this.#background.style.visibility = '';
    this.#cards.remove();
    this.#view.style.transform = '';
    this.#container.style.transform = '';
    Reflect.deleteProperty(this.#container, 'scrollLeft');
    this.#scrollTo(this.#landed);
    this.#renderer.shadowRoot!.removeEventListener('scroll', stop, true);
    (this.#renderer as EventTarget).removeEventListener('relocate', stop, true);
  }

  #place() {
    const { scale, y } = this.#position;
    this.#view.style.transform = `translateY(${y}px) scale(${scale})`;
  }

  #draw() {
    const offset = -this.#page * this.#width * this.#sign;
    this.#container.style.transform = `translateX(${offset}px)`;
    this.#cards.style.transform = `translateX(${offset}px)`;
    const middle = Math.round(this.#page);
    const first = Math.max(0, middle - CARD_REACH);
    const last = Math.min(this.pageCount - 1, middle + CARD_REACH);
    const cards = this.#cards.children as HTMLCollectionOf<HTMLElement>;
    const range = `${first}-${last}`;
    if (this.#cards.dataset['range'] === range) return;
    this.#cards.dataset['range'] = range;
    while (cards.length > last - first + 1) cards[0]!.remove();
    while (cards.length < last - first + 1) {
      const card = document.createElement('div');
      card.style.cssText =
        'position:absolute;top:0;height:100%;border-radius:14px;' +
        'background:var(--color-base-100);box-shadow:0 2px 14px rgb(0 0 0 / .22)';
      this.#cards.append(card);
    }
    for (let i = 0; i < cards.length; i++) {
      const left = this.#left + (first + i) * this.#width * this.#sign;
      cards[i]!.style.left = `${left + PAGE_GAP}px`;
      cards[i]!.style.width = `${this.#width - PAGE_GAP * 2}px`;
    }
  }
}

function stop(event: Event) {
  event.stopImmediatePropagation();
}
