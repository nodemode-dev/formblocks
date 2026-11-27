import { library } from '../io/library';
import { VERSION } from '../version';
import { commands } from './commands';
import { Dialog } from './dialogs';
import { el, q, setText } from './dom';
import { S, fill } from './strings';

const T = S.about;

class AboutBox extends Dialog {
  private readonly lib = el<HTMLParagraphElement>('<p class="ui-dialog-text"></p>');
  private readonly attribution = el<HTMLParagraphElement>('<p class="ui-note ui-about-attribution"></p>');

  constructor() {
    super(T.title);
    const head = el(`<div class="ui-about-head"><img class="ui-about-mark" src="/mark.png" width="64" height="64" alt=""><div><div class="ui-about-name">${S.app}</div><div class="ui-note ui-about-version"></div></div></div>`);
    setText(q(head, '.ui-about-version'), fill(T.version, { version: VERSION }));
    const lead = el<HTMLParagraphElement>(`<p class="ui-dialog-text">${T.lead}</p>`);
    const licence = el<HTMLParagraphElement>(`<p class="ui-note">${T.licence}</p>`);
    this.body.append(head, lead, this.lib, this.attribution, licence);
    library.onChange(() => this.paint());
    this.paint();
  }

  private paint(): void {
    const s = library.status;
    setText(this.lib, s?.found ? fill(T.library, { update: s.update, folder: s.folder ?? '' }) : T.noLibrary);
    setText(this.attribution, s?.card.attribution ?? '');
  }

  show(): void {
    void library.refresh();
    this.open();
  }
}

let box: AboutBox | null = null;

commands.add({
  id: 'help.about',
  title: T.cmd.title,
  summary: T.cmd.summary,
  icon: 'info',
  group: S.group.help,
  run: () => { box ??= new AboutBox(); box.show(); },
});
