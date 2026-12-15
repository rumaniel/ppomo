import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import { createController } from './controller';
import { browserDevice } from './device';
import { openStore } from './store';
import { App } from './ui/App';
import './ui/style.css';
import { updateWhenIdle } from './update';

const controller = createController(() => openStore(), browserDevice());
render(<App controller={controller} />, document.getElementById('app')!);
void controller.init();
setInterval(controller.tick, 250);

const applyUpdate = registerSW({
  immediate: true,
  onNeedRefresh: updateWhenIdle(controller, () => void applyUpdate(true)),
});
