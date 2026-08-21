export type AutosaveState = 'saving' | 'saved' | 'failed';

export interface AutosaveOutcome {
  ok: boolean;
  message?: string;
}

interface Scheduled<T> {
  status: string;
  payload: T;
}

interface Options<T> {
  save: (payload: T) => Promise<AutosaveOutcome>;
  delayMs: number;
  onState?: (state: AutosaveState, message?: string) => void;
}

const AUTOSAVABLE = 'draft';

export class Autosave<T> {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastSaved: string | null = null;

  constructor(private readonly options: Options<T>) {}

  schedule({ status, payload }: Scheduled<T>): void {
    if (status !== AUTOSAVABLE) {
      return;
    }

    if (JSON.stringify(payload) === this.lastSaved) {
      return;
    }

    this.cancel();
    this.timer = setTimeout(() => {
      void this.run(payload);
    }, this.options.delayMs);
  }

  cancel(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private async run(payload: T): Promise<void> {
    this.timer = null;
    this.lastSaved = JSON.stringify(payload);
    this.options.onState?.('saving');

    const result = await this.options.save(payload);

    if (result.ok) {
      this.options.onState?.('saved');

      return;
    }

    this.lastSaved = null;
    this.options.onState?.('failed', result.message);
  }
}
