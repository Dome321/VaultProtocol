import { heistAudio } from './audio/sound';
import type { CampaignState } from './core/campaign';
import { hqPerks } from './core/headquarters';
import type { MissionDefinition } from './core/mission';
import { createSettings, missionBrief } from './ui/mainMenu';
import { loader } from './ui/loader';
import { Menu, type MenuEntry, type MenuPage } from './ui/menu';

/** Menü vor und während eines Einsatzes (Start und Esc): links die Auswahl, dahinter der Ort des Überfalls (main.ts zeichnet ihn weiter). */
export interface MissionMenuHooks {
  mission: MissionDefinition;
  campaign: CampaignState;
  koop: boolean;
  resume(): void;
  /** Einsatz ohne Wertung verlassen. */
  leave(): void;
  /** Admin-Menü öffnen, wenn dieser Rechner es darf. */
  admin(): (() => void) | null;
  /** Planungstafel öffnen. */
  plan(): void;
  /** Ein Fenster liegt darüber. */
  blocked(): boolean;
}

export class MissionMenu {
  private readonly menu = new Menu();
  private started = false;
  private readonly page: MenuPage;

  constructor(hooks: MissionMenuHooks) {
    this.menu.blocked = hooks.blocked;
    const settings = createSettings(this.menu);
    const brief = missionBrief(hooks.mission, hqPerks(hooks.campaign.hq).planRoutes);
    const go = () => {
      heistAudio.unlock();
      this.started = true;
      hooks.resume();
    };
    const leavePage: MenuPage = {
      title: 'Einsatz abbrechen',
      entries: () => [
        { label: 'Einsatz verlassen', action: hooks.leave, detail: '<h2>Einsatz verlassen</h2><p>Die Beute aus diesem Einsatz ist dann weg.</p>' },
        { label: 'Weiterspielen', action: () => this.menu.back() },
      ],
    };
    this.page = {
      title: hooks.mission.name,
      onBack: go,
      entries: (): MenuEntry[] => {
        const admin = hooks.admin();
        return [
          { label: this.started ? 'Weiter' : 'Einsatz starten', action: go, detail: brief },
          ...(this.started && !hooks.koop ? [{ label: 'Neu starten', action: () => void loader.leave(hooks.mission.name, () => location.reload()), detail: brief }] : []),
          { label: 'Plan ansehen und ändern', action: hooks.plan, detail: brief },
          ...(admin ? [{ label: 'Admin-Menü', action: admin }] : []),
          { label: 'Einstellungen', action: () => this.menu.push(settings) },
          this.started ? { label: 'Einsatz abbrechen', action: () => this.menu.push(leavePage) } : { label: 'Zurück', action: hooks.leave },
        ];
      },
    };
  }

  /** Gestartet, ohne dass dieses Menü je offen war (allererster Überfall). */
  markStarted(): void {
    this.started = true;
  }

  get open(): boolean {
    return this.menu.open;
  }

  setVisible(visible: boolean): void {
    if (visible === this.open) return;
    document.body.classList.toggle('mission-menu', visible);
    if (visible) return this.menu.show(this.page);
    this.started = true;
    this.menu.hide();
  }
}
