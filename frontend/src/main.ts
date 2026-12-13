import './ui/boot-scale';
import { startApp } from './app';
import './ui/themes';
import './ui/topbar';
import './ui/menu';
import './ui/desktop';
import './ui/doc-tabs';
import './ui/home';
import './ui/side-panel';
import './ui/model-view';
import './ui/status';
import './ui/desktop-entry';
import './ui/interface-size';
import './ui/overlaps';
import './dock-adapter';
import { claimKey } from './io/api';

void claimKey().finally(startApp);
