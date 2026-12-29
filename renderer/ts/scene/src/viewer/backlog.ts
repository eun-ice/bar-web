// Keeps the pictures sent to the graphics from piling up. The page can send them faster than slow
// graphics (or a processor that draws in their place) get them done. The pile is then drawn to
// its end, and until then the page's frames stop and the player's camera answers late.
const LATE_MS = 100; // a picture that takes longer is behind; faster ones may overlap freely
const MOST_WAITING = 2; // of pictures that are behind: one being drawn and the next
export const GIVE_UP_MS = 6000; // on hearing that a picture is done; slow graphics take half of it

export class Backlog {
  private sentAt: number[] = []; // of the pictures not done yet, the oldest first
  private lastTookMs = 0;
  private told = true; // the graphics tell when a picture is done

  /** A picture was sent at `now` (ms); `done` settles once it is drawn. */
  sent(now: number, done: Promise<void>, clock: () => number = () => performance.now()): void {
    if (this.told) this.sentAt.push(now);
    const finish = () => {
      this.told = true;
      this.lastTookMs = clock() - now;
      this.sentAt = this.sentAt.filter((at) => at > now); // done in the order they were sent
    };
    done.then(finish, finish);
  }

  /** Whether the next picture has to wait for one before it. */
  full(now: number): boolean {
    const [oldest] = this.sentAt;
    if (oldest === undefined || this.sentAt.length < MOST_WAITING) return false;
    const age = now - oldest;
    if (age > GIVE_UP_MS) this.giveUp();
    return this.told && Math.max(this.lastTookMs, age) > LATE_MS;
  }

  // Nothing is heard of the pictures: they are forgotten, and none is waited for until one is
  // told of again.
  private giveUp(): void {
    this.sentAt = [];
    this.told = false;
  }
}
