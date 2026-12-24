interface SlotConfigurations {
  /** User configuration for maximum item inside a reel */
  maxReelItems?: number;
  /** User configuration for whether winner should be removed from name list */
  removeWinner?: boolean;
  /** User configuration for element selector which reel items should append to */
  reelContainerSelector: string;
  /** User configuration for callback function that runs before spinning reel */
  onSpinStart?: () => void;
  /** User configuration for callback function that runs after spinning reel */
  onSpinEnd?: (winner: string) => void;

  /** User configuration for callback function that runs after user updates the name list */
  onNameListChanged?: () => void;
}

/** Class for doing random name pick and animation */
export default class Slot {
  /** List of names to draw from */
  private nameList: string[];

  /** The name list as it was set, including winners that are removed from nameList */
  private fullNameList: string[];

  /** Whether there is already a name (first of the list, or previous winner) displayed in reel */
  private haveDisplayedName: boolean;

  /** Container that hold the reel items */
  private reelContainer: HTMLElement | null;

  /** Maximum item inside a reel */
  private maxReelItems: NonNullable<SlotConfigurations['maxReelItems']>;

  /** Whether winner should be removed from name list */
  private shouldRemoveWinner: NonNullable<SlotConfigurations['removeWinner']>;

  /** Reel animation object instance */
  private reelAnimation?: Animation;

  /** Callback function that runs before spinning reel */
  private onSpinStart?: NonNullable<SlotConfigurations['onSpinStart']>;

  /** Callback function that runs after spinning reel */
  private onSpinEnd?: NonNullable<SlotConfigurations['onSpinEnd']>;

  /** Callback function that runs after spinning reel */
  private onNameListChanged?: NonNullable<SlotConfigurations['onNameListChanged']>;

  /**
   * Constructor of Slot
   * @param maxReelItems  Maximum item inside a reel
   * @param removeWinner  Whether winner should be removed from name list
   * @param reelContainerSelector  The element ID of reel items to be appended
   * @param onSpinStart  Callback function that runs before spinning reel
   * @param onNameListChanged  Callback function that runs when user updates the name list
   */
  constructor(
    {
      maxReelItems = 30,
      removeWinner = true,
      reelContainerSelector,
      onSpinStart,
      onSpinEnd,
      onNameListChanged
    }: SlotConfigurations
  ) {
    this.nameList = [];
    this.fullNameList = [];
    this.haveDisplayedName = false;
    this.reelContainer = document.querySelector(reelContainerSelector);
    this.maxReelItems = maxReelItems;
    this.shouldRemoveWinner = removeWinner;
    this.onSpinStart = onSpinStart;
    this.onSpinEnd = onSpinEnd;
    this.onNameListChanged = onNameListChanged;

    // Create reel animation
    this.reelAnimation = this.reelContainer?.animate(
      [
        { transform: 'none', filter: 'blur(0)' },
        { filter: 'blur(1px)', offset: 0.5 },
        // Here we transform the reel to move up and stop at the top of last item
        // The reel always holds maxReelItems items of equal height while spinning
        { transform: `translateY(-${((this.maxReelItems - 1) / this.maxReelItems) * 100}%)`, filter: 'blur(0)' }
      ],
      {
        duration: this.maxReelItems * 100, // 100ms for 1 item
        easing: 'ease-in-out',
        iterations: 1
      }
    );

    this.reelAnimation?.cancel();
  }

  /**
   * Setter for name list
   * @param names  List of names to draw a winner from
   */
  set names(names: string[]) {
    this.nameList = names;
    this.fullNameList = [...names];

    const reelItemsToRemove = this.reelContainer?.children
      ? Array.from(this.reelContainer.children)
      : [];

    reelItemsToRemove
      .forEach((element) => element.remove());

    this.haveDisplayedName = names.length > 0;

    if (this.reelContainer && names.length) {
      this.reelContainer.appendChild(Slot.createReelItem(names[0]));
    }
    this.setNeighbours(names.length > 1 ? names[names.length - 1] : '', names[1]);

    if (this.onNameListChanged) {
      this.onNameListChanged();
    }
  }

  /** Getter for name list */
  get names(): string[] {
    return this.nameList;
  }

  /** Whether any winner has been removed from the name list */
  get hasRemovedNames(): boolean {
    return this.nameList.length < this.fullNameList.length;
  }

  /** Getter for the name list including removed winners */
  get allNames(): string[] {
    return this.fullNameList;
  }

  /**
   * Sets the names in the draw while keeping removed winners
   * @param names  Names that are still in the draw
   * @param allNames  Names including removed winners
   */
  public restoreNames(names: string[], allNames: string[]) {
    this.names = names;
    this.fullNameList = allNames;
  }

  /** Puts all removed winners back to the name list */
  public resetNames() {
    this.names = this.fullNameList;
  }

  /**
   * Setter for shouldRemoveWinner
   * @param removeWinner  Whether the winner should be removed from name list
   */
  set shouldRemoveWinnerFromNameList(removeWinner: boolean) {
    this.shouldRemoveWinner = removeWinner;
  }

  /** Getter for shouldRemoveWinner */
  get shouldRemoveWinnerFromNameList(): boolean {
    return this.shouldRemoveWinner;
  }

  /** Creates the element that displays a name inside the reel */
  private static createReelItem(name: string): HTMLDivElement {
    const reelItem = document.createElement('div');
    reelItem.textContent = name;
    return reelItem;
  }

  /** Sets the names displayed above the first and below the last reel item */
  private setNeighbours(previous = '', next = '') {
    this.reelContainer?.setAttribute('data-previous', previous);
    this.reelContainer?.setAttribute('data-next', next);
  }

  /**
   * Returns a new array where the items are shuffled
   * @template T  Type of items inside the array to be shuffled
   * @param array  The array to be shuffled
   * @returns The shuffled array
   */
  private static shuffleNames<T = unknown>(array: T[]): T[] {
    const keys = Object.keys(array) as unknown[] as number[];
    const result: T[] = [];
    for (let k = 0, n = keys.length; k < array.length && n > 0; k += 1) {
      // eslint-disable-next-line no-bitwise
      const i = Math.random() * n | 0;
      const key = keys[i];
      result.push(array[key]);
      n -= 1;
      const tmp = keys[n];
      keys[n] = key;
      keys[i] = tmp;
    }
    return result;
  }

  /**
   * Function for spinning the slot
   * @returns Whether the spin is completed successfully
   */
  public async spin(): Promise<boolean> {
    if (!this.nameList.length) {
      console.error('Name List is empty. Cannot start spinning.');
      return false;
    }

    if (this.onSpinStart) {
      this.onSpinStart();
    }

    const { reelContainer, reelAnimation, shouldRemoveWinner } = this;
    if (!reelContainer || !reelAnimation) {
      return false;
    }

    // Shuffle names and create reel items
    let randomNames = Slot.shuffleNames<string>(this.nameList);

    while (randomNames.length && randomNames.length < this.maxReelItems) {
      randomNames = [...randomNames, ...randomNames];
    }

    randomNames = randomNames.slice(0, this.maxReelItems - Number(this.haveDisplayedName));

    const fragment = document.createDocumentFragment();

    randomNames.forEach((name) => {
      fragment.appendChild(Slot.createReelItem(name));
    });

    reelContainer.appendChild(fragment);

    const winner = randomNames[randomNames.length - 1];
    const next = randomNames.find((name) => name !== winner);
    this.setNeighbours(reelContainer.getAttribute('data-previous') ?? '', next);

    console.info('Displayed items: ', randomNames);
    console.info('Winner: ', winner);

    // Remove winner form name list if necessary
    if (shouldRemoveWinner) {
      this.nameList.splice(this.nameList.indexOf(winner), 1);
    }

    console.info('Remaining: ', this.nameList);

    // Play the spin animation
    const animationPromise = new Promise((resolve) => {
      reelAnimation.onfinish = resolve;
    });

    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      reelAnimation.play();
    } else {
      reelAnimation.finish();
    }

    await animationPromise;

    // Sets the current playback time to the end of the animation
    // Fix issue for animatin not playing after the initial play on Safari
    reelAnimation.finish();

    Array.from(reelContainer.children)
      .slice(0, reelContainer.children.length - 1)
      .forEach((element) => element.remove());

    // Every item is the same name when only one is left, so there is no neighbour to show
    this.setNeighbours(next && randomNames[randomNames.length - 2], next);

    this.haveDisplayedName = true;

    if (this.onSpinEnd) {
      this.onSpinEnd(winner);
    }
    return true;
  }
}
