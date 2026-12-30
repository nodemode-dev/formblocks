import { hideBrowserMenu } from './ui/browser-menu';
import { startLanguage, startPageTranslator, translateStrings } from './ui/i18n';
import { S } from './ui/strings';
import { A } from './ui/suite-strings';
import { AN } from './ui/anim-strings';
import { AR } from './ui/arrange/strings';
import { DP } from './ui/dock-panels/strings';
import { FS } from './ui/favourites-strings';
import { FD } from './ui/formdesign-strings';
import { XT } from './ui/extra-strings';
import { GD } from './ui/guide-strings';
import { HS } from './ui/hide-strings';
import { MN } from './ui/manual-strings';
import { MT } from './ui/material-strings';
import { MB } from './ui/mobile-strings';
import { I } from './ui/model-info-strings';
import { MP } from './ui/my-panels/strings';
import { LV } from './ui/live-strings';
import { P } from './ui/panel-strings';
import { CP } from './ui/path-strings';
import { PL } from './ui/play-strings';
import { RL } from './ui/rail-strings';
import { R } from './ui/render-strings';
import { SC } from './ui/scene-strings';
import { SM } from './ui/submodel-strings';
import { TL } from './ui/tool-strings';
import { TK } from './ui/touch-strings';
import { UX } from './ui/ux-strings';
import { W } from './ui/workspace-strings';
import { WORDS } from './ui/palette/strings';
import { STRINGS } from './dock/strings';

hideBrowserMenu();
void startLanguage()
  .then(() => {
    for (const s of [
      S, A, FS, HS, MB, I, LV, P, RL, R, SM, TK, TL,
      W, PL, DP,
      AN,
      CP,
      SC,
      FD,
      MN,
      MP,
      GD,
      UX,
      AR,
      XT,
      MT,
      WORDS, STRINGS,
    ]) translateStrings(s);
  })
  .then(() => import('./start'))
  .then(startPageTranslator);
