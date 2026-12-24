import './ui/boot-scale';
import { startApp } from './app';
import './ui/themes';
import './ui/topbar';
import './ui/tool-rail';
import './ui/menu';
import './ui/desktop';
import './ui/doc-tabs';
import './ui/home';
import './ui/side-panel';
import './ui/model-view';
import './ui/touch-keys';
import './ui/status';
import './ui/mobile-notice';
import './ui/desktop-entry';
import './ui/interface-size';
import './ui/overlaps';
import './dock-adapter';
import { claimKey } from './io/api';
import { onShellMounted } from './ui/shell';
import { mobile, startAndroid } from './ui/android';
import { q, setText } from './ui/dom';
import { openModel } from './ui/file-actions';
import { A } from './ui/suite-strings';

startAndroid((path) => { void openModel(path); });
onShellMounted(({ hosts }) => { if (mobile()) setText(q(hosts.main, '.ui-no-webgl'), A.android.noView); });

void claimKey().finally(startApp);
