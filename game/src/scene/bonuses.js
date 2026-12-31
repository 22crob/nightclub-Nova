// ClubScene methods: big tips. Now and then (BONUS.everyMs) a happy guest
// hands over BONUS.amount, and guests who admire a decoration tip for it
// (activities.js). Both go straight into the cash, with the same little green
// $ over their head as any money made (floatMoney() in staff.js). They used
// to be giant gold coins to click; the owner wanted just a dollar sign that
// appears and fades away (December 2026).
// Mixed into ClubScene (see ClubScene.js); `this` is the scene.
import { BONUS, PATRON_POPUP_Y } from '../config.js';
import { SFX } from '../sfx.js';
import { randRange } from '../util.js';

export class BonusesMixin {
  // Runs with the patron tick: a big tip now and then.
  tickBonuses() {
    const now = this.time.now;
    if (this.nextBonusAt === undefined) this.nextBonusAt = now + randRange(...BONUS.everyMs);
    if (now < this.nextBonusAt || this.guestsHidden) return; // not while the club is being edited
    const happy = this.patrons.filter((p) => !p.gone && !p.leaving && !p.inScene && !p.arguing && p.mood >= BONUS.minMood && p.container.visible);
    if (happy.length === 0) { this.nextBonusAt = now + 3000; return; } // try again soon
    this.payBonus(happy[Math.floor(Math.random() * happy.length)]);
    this.nextBonusAt = now + randRange(...BONUS.everyMs);
  }

  // A guest's big tip (BONUS.amount), or with `kind` 'tip' one for a
  // decoration they admired.
  payBonus(patron, kind = 'cash', amount = BONUS.amount) {
    this.bumpGoal(kind === 'tip' ? 'admired' : 'bonuses');
    this.cash += amount;
    this.noteIncome('bonuses', amount);
    patron.spent = (patron.spent || 0) + amount;
    if (this.partyStats) {
      this.partyStats.bonuses = (this.partyStats.bonuses || 0) + 1;
      this.partyStats.bonusCash = (this.partyStats.bonusCash || 0) + amount;
    }
    SFX.tip();
    const show = () => {
      if (patron.gone || !patron.container.active || !patron.container.visible) return;
      this.floatMoney(patron.container.x, patron.container.y - PATRON_POPUP_Y, false);
      this.popReaction(patron, 'excited', 1200); // once the $ has gone
    };
    if (kind === 'tip') this.time.delayedCall(1300, show); // after their WOW!
    else show();
    this.updateUI();
  }
}
