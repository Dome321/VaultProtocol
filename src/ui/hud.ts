import { WEB } from '../edition';
import { num, tr, usd } from '../i18n/lang';
import { callLine } from '../audio/calls';
import { koopShare } from '../core/economy';
import { WEAPONS } from '../core/weapons';
import type { Gadget } from '../render/player';
import { slotBar } from './slotBar';
import type { GuideStep } from '../core/guide';
import { lentShare, levelOf, levelReward, titleOf, xpAt, type LevelGain } from '../core/level';
import { unlockNames, unlocksAt } from '../core/unlocks';
import { StoryRadio } from '../core/story';
import type { Achievement } from '../core/achievements';
import { SPECIAL_LABEL, type Special, type SpecialKind, type SpecialResult } from '../core/specials';
import { heistAudio } from '../audio/sound';
import { briefingFacts, FEATURE_TEXT } from '../core/briefing';
import { deserialize, hasItem, itemById, MAX_HEAT, type CampaignState, type ItemId, type Payout } from '../core/campaign';
import type { CrewCommand, CrewState } from '../core/crew';
import { DIFFICULTIES } from '../core/difficulty';
import type { HeistFrame, HeistSession } from '../core/heist';
import { LOOT_KINDS } from '../core/loot';
import type { MissionDefinition } from '../core/mission';
import type { Stance } from '../core/perception';
import { STAGE_NAMES } from '../core/police';
import { getQualityPreset, setQualityLevel, type QualityLevel } from '../render/quality';
import { getActiveCameraPose, getRenderStats, setFocusedTarget } from '../render/scene';
import { getKoopPlayerName, KOOP_COLOR_HEX } from '../render/models/operative';
import { getUserSettings, updateUserSettings } from './settings';
import { CAMPAIGN_STORAGE_KEY, TITLE_ENTERED_KEY } from './session';
import { inPlay, padPlaying, releasePointer } from '../input/pointer';
import { onKeysChange, showKeys, shownKey } from '../input/keys';
import { loader } from './loader';
import { describeTarget } from './targetLabel';

const STANCE_LABEL: Record<Stance, string> = {
  crouch: 'Geduckt (leise)',
  stand: 'Gehen',
  sprint: 'Sprinten (laut)',
};
const CREW_STATE_LABEL: Record<CrewState, string> = {
  follow: 'Folgt',
  hold: 'Wartet',
  fetch: 'Holt Tasche',
  carry: 'Trägt Beute',
  returning: 'Kehrt zurück',
  down: 'Am Boden',
};
interface WheelOption {
  cmd: CrewCommand;
  label: string;
  sub: string;
  key: string;
  angleDeg: number;
}
const CREW_WHEEL_OPTIONS: readonly WheelOption[] = [
  { cmd: 'follow', label: 'Folgen', sub: 'Bei mir bleiben', key: '1', angleDeg: -90 },
  { cmd: 'carry', label: 'Tasche tragen', sub: 'Beute zum Ausgang', key: '2', angleDeg: -18 },
  { cmd: 'jamCamera', label: 'Kamera stören', sub: '20 s ausschalten', key: '3', angleDeg: 54 },
  { cmd: 'distract', label: 'Ablenken', sub: 'Geräusch (8 m)', key: '4', angleDeg: 126 },
  { cmd: 'hold', label: 'Warten', sub: 'Hier bleiben', key: '5', angleDeg: 198 },
];
const STATUS_LABEL = {
  stealth: 'Unentdeckt',
  loud: 'Alarm',
  escaped: 'Entkommen',
  failed: 'Festgenommen',
} as const;
const ITEM_LABEL: Record<string, string> = {
  keycard: 'Schlüsselkarte',
  drill: 'Bohrer',
  torch: 'Schneidbrenner',
  thermite: 'Thermit-Ladung',
  glasscutter: 'Glasschneider',
  cloner: 'Kartenkloner',
  badge: 'Dienstausweis',
  fingerprint: 'Fingerabdruck (Prokurist)',
  emp: 'EMP-Ladung',
  uniform: 'Personal-Uniform',
  forgery: 'Fälschung „Mondgarten“',
  vaultcode: 'Tresorcode',
  tresorcode: 'Tresorcode aus der Direktion',
  druckplatte: 'Druckplatte aus dem Atelier',
  papier: 'Sicherheitspapier aus dem Lager',
  platteDrin: 'eingelegte Druckplatte',
  papierDrin: 'eingelegtes Papier',
  seriennummern: 'Seriennummern aus dem Leitstand',
  schliessplan: 'Schließplan aus dem Archiv',
  siegel: 'Direktionsschlüssel',
  airflow: 'Lüftungsspülung',
  zipties: 'Kabelbinder',
  jammer: 'Störsender',
  armor: 'Schutzweste',
  freeHands: 'freie Hände (G = Tasche ablegen)',
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const fmtTime = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const RING_CIRCUMFERENCE = 2 * Math.PI * 19; // r = 19 → ~119.38

/**
 * Taktisches DOM-HUD für Vault Protocol (Meilenstein 1 + 2):
 * - Ziele, Alarmstatus, Kamera-Status, Polizei-Eskalation & Verhandlungs-Timer, gesicherte Beute
 * - Pager-Countdown, Dietrich-Minispiel, Bohrer-Status, Stromausfall-Badge
 * - Lebensbalken, Munition & Nachladen, Geiseln & Kabelbinder, Gewichtsanzeige (alle 5 Beutearten)
 * - Entdeckungsbalken + Richtungspfeil, kreisförmiger [F]-Fortschritt, Blendeffekt, Treffer-Vignette
 * - Start-/Pause-Overlay & erweitertes Debriefing (Entkommen / Festgenommen)
 */
export class Hud {
  private readonly el: Record<string, HTMLElement> = {};
  private lastKey: Record<string, string> = {};
  private startedOnce = false;
  private lastSecuredLoot = 0;
  private damageFlash = 0;
  private callTimer = 0;
  private stageBannerTimer = 0;
  private stageBannerText = '';
  private hitmarkerTimer = 0;
  /** Letzter eigener Treffer saß im Kopf. */
  private headKill = false;
  private hitmarkerKind: 'hit' | 'shield' | 'kill' | 'head' = 'hit';
  private briefingMapBuilt = false;
  private getawayInitialDelay = 30;
  private fpsFrames = 0;
  private fpsLastMs = performance.now();
  private onReturnToHideout?: () => void;

  // Befehlsrad für Komplizin Mara (Taste V halten)
  private hasCrew = false;
  private crewDown = false;
  private crewJamUsed = false;
  private minigameActive = false;
  private wheelOpen = false;
  private wheelSelectedCmd: CrewCommand | null = null;
  private wheelCursorX = 0;
  private wheelCursorY = 0;
  /** Tab gehalten: alle Ziele, Beute, Kameras, Inventar und Meldungen. */
  private full = false;
  /** Bis wann (Einsatzzeit) Beute und Waffenname nach einer Änderung sichtbar bleiben. */
  private lootUntil = 0;
  private weaponUntil = 0;
  private weaponShown = '';
  /** Ausrüstung in der Hand (setzt main.ts). */
  gadget: () => Gadget | null = () => null;

  constructor(root: HTMLElement, onStart: () => void, onReturnToHideout?: () => void) {
    this.onReturnToHideout = onReturnToHideout;
    root.innerHTML = `
      <div class="flash-overlay" data-k="flash"></div>
      <div class="damage-overlay" data-k="damage"></div>

      <div class="objective-col"><div class="panel objectives" data-k="objectives"></div>
      <div class="contract" data-k="contract"></div></div>
      <div class="waypoint hidden" data-k="waypoint"><i></i><b></b></div>
      <div class="money-pops" data-k="moneyPops"></div>
      <div class="danger" data-k="danger"></div>

      <div class="top-right">
        <div class="panel status" data-k="status"></div>
        <div class="panel police-box hidden" data-k="policeBox"></div>
        <div class="panel convoy-box hidden" data-k="convoyBox"></div>
        <div class="panel jammer-box hidden" data-k="jammerBox"></div>
        <div class="panel getaway-box hidden" data-k="getawayBox"></div>
        <div class="panel timelock-box hidden" data-k="timelockBox"></div>
        <div class="panel dualkey-box hidden" data-k="dualKeyBox"></div>
        <div class="panel cam-status" data-k="camStatus"></div>
        <div class="panel loot-box" data-k="lootBox"></div>
        <div class="panel drill-box hidden" data-k="drillBox"></div>
      </div>

      <div class="panel detection hidden" data-k="detection">
        <span data-k="detLabel">Entdeckung</span>
        <div class="track"><div class="fill" data-k="detFill"></div></div>
      </div>

      <div class="stage-banner hidden" data-k="stageBanner"></div>
      <div class="call-line hidden" data-k="callLine"></div>
      <div class="pager-banner hidden" data-k="pager"></div>
      <div class="crew-revive-banner hidden" data-k="crewReviveBanner">Mara liegt am Boden: hingehen &amp; <kbd>F</kbd> halten zum Wiederbeleben</div>

      <div class="crew-wheel hidden" data-k="crewWheel"></div>

      <div class="threat-ring hidden" data-k="threatRing">
        <div class="threat-arrow" data-k="threatArrow">▲</div>
      </div>
      <div class="hitmarker hidden" data-k="hitmarker">
        <span class="hm-tl"></span><span class="hm-tr"></span>
        <span class="hm-bl"></span><span class="hm-br"></span>
      </div>
      <div class="crosshair" data-k="crosshair"></div>

      <div class="panel prompt hidden" data-k="prompt"></div>
      <div class="panel lockpick-box hidden" data-k="lockpick"></div>
      <div class="panel tutorial-hint hidden" data-k="tutorialHint"></div>
      <div class="lock-hint hidden" data-k="lockHint">Klicken für Maussteuerung · <kbd>${WEB ? 'P' : 'Esc'}</kbd> = Pause</div>

      <div class="bottom-left">
        <div class="panel koop-crew-box hidden" data-k="koopCrewBox"></div>
        <div class="panel crew-box hidden" data-k="crewBox"></div>
        <div class="panel carry-box hidden" data-k="carry"></div>
        <div class="panel vitals-box" data-k="vitals"></div>
        <div class="panel info" data-k="info"></div>
      </div>

      <div class="fps-badge hidden" data-k="fps"></div>

      <div class="bottom-right">
        <div class="panel log" data-k="log"></div>
        <div class="panel weapon-box" data-k="weapon"></div>
        <div class="slot-bar" data-k="slots"></div>
      </div>

      <div class="overlay" data-k="start">
        <div class="card start-card">
          <div class="badge" data-k="overlayBadge">EINSATZ-BRIEFING</div>
          <div class="koop-running-banner hidden" data-k="koopRunningBanner">KOOP-PARTIE LÄUFT BEREITS – KLICKE SOFORT AUF „EINSATZ STARTEN“!</div>
          <h1 data-k="overlayTitle">VAULT PROTOCOL</h1>
          <h2 data-k="overlaySub">Filiale Lindenhof – Einsatz-Briefing</h2>
          <div class="briefing-grid">
            <div class="briefing-controls">
              <table>
                <tr><td>Bewegen</td><td><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd></td></tr>
                <tr><td>Sprinten (laut) / Ducken (leise)</td><td><kbd>Shift</kbd> / <kbd>C</kbd></td></tr>
                <tr><td>Springen</td><td><kbd>Leertaste</kbd></td></tr>
                <tr><td>Interagieren / Takedown / Pager / Schultern</td><td><kbd>F</kbd> gedrückt halten</td></tr>
                <tr><td>Dietrich- / Hack-Minispiel</td><td><kbd>F</kbd> drücken im grünen/cyan Feld</td></tr>
                <tr><td>Schießen / Nachladen</td><td><kbd>LMB</kbd> / <kbd>R</kbd></td></tr>
                <tr><td>Zivilisten einschüchtern, Wache vor dem Funkspruch stoppen</td><td><kbd>Q</kbd></td></tr>
                <tr><td>Münze werfen (Ablenkung)</td><td><kbd>T</kbd></td></tr>
                <tr><td>Kameras stören (Störsender)</td><td><kbd>H</kbd></td></tr>
                <tr><td>Komplizin Mara befehligen (ab M5)</td><td><kbd>V</kbd> halten</td></tr>
                <tr><td>Tasche / Körper ablegen · Ton stumm</td><td><kbd>G</kbd> / <kbd>M</kbd></td></tr>
                <tr><td>Pause / Maus frei</td><td><kbd>${WEB ? 'P' : 'Esc'}</kbd></td></tr>
              </table>
            </div>
            <div class="briefing-map-wrap">
              <div class="briefing-map-title">GRUNDRISS · ÜBERSICHT</div>
              <div class="briefing-map" data-k="briefingMap"></div>
              <div class="briefing-legend">
                <span><i class="lg-start"></i>Start</span>
                <span><i class="lg-exit"></i>Fluchtpunkt</span>
                <span><i class="lg-van"></i>Fluchtwagen</span>
                <span><i class="lg-vault"></i>Tresor</span>
                <span><i class="lg-door"></i>Türen</span>
              </div>
            </div>
          </div>
          <div class="briefing-facts" data-k="briefingFacts"></div>
          <div class="quality-row">
            <span>Grafik-Qualität</span>
            <div class="quality-btns" data-k="qualityBtns">
              <button type="button" class="q-btn" data-q="minimal">Sehr niedrig</button>
              <button type="button" class="q-btn" data-q="low">Niedrig</button>
              <button type="button" class="q-btn" data-q="medium">Mittel</button>
              <button type="button" class="q-btn" data-q="high">Hoch</button>
            </div>
          </div>
          <div class="audio-settings-row" data-k="hudSettings">
            <label>Effekte <input type="range" min="0" max="100" data-hud-set="effects" /></label>
            <label>Musik <input type="range" min="0" max="100" data-hud-set="music" /></label>
            <label>Maus <input type="range" min="20" max="300" step="5" data-hud-set="mouseSensitivity" /></label>
            <label>FOV <input type="range" min="60" max="100" step="1" data-hud-set="fov" /></label>
          </div>
          <div class="actions">
            <button type="button" class="btn primary" data-k="resumeBtn">Einsatz starten</button>
            <button type="button" class="btn secondary hidden" data-k="restartBtn">Noch einmal</button>
          </div>
          <div class="hint" data-k="overlayHint">Klicken zum Starten</div>
        </div>
      </div>
      <div class="overlay hidden" data-k="debrief"></div>`;

    root.querySelectorAll<HTMLElement>('[data-k]').forEach((n) => (this.el[n.dataset.k!] = n));

    const startAction = () => {
      heistAudio.unlock();
      this.startedOnce = true;
      onStart();
    };
    this.el.start.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-k="restartBtn"], [data-k="qualityBtns"], [data-k="hudSettings"]')) return;
      startAction();
    });
    this.el.restartBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      location.reload();
    });

    const syncQualityUi = (active: QualityLevel) => {
      this.el.qualityBtns.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.q === active);
      });
    };
    syncQualityUi(getQualityPreset().level);
    this.el.qualityBtns.addEventListener('click', (e) => {
      e.stopPropagation();
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-q]');
      if (!btn) return;
      const lvl = btn.dataset.q as QualityLevel;
      setQualityLevel(lvl);
      syncQualityUi(lvl);
    });

    const syncHudSliders = () => {
      const us = getUserSettings();
      const sfx = this.el.hudSettings.querySelector<HTMLInputElement>('[data-hud-set="effects"]');
      const mus = this.el.hudSettings.querySelector<HTMLInputElement>('[data-hud-set="music"]');
      const sens = this.el.hudSettings.querySelector<HTMLInputElement>('[data-hud-set="mouseSensitivity"]');
      const fov = this.el.hudSettings.querySelector<HTMLInputElement>('[data-hud-set="fov"]');
      if (sfx) sfx.value = String(Math.round(us.volume.effects * 100));
      if (mus) mus.value = String(Math.round(us.volume.music * 100));
      if (sens) sens.value = String(Math.round(us.mouseSensitivity * 100));
      if (fov) fov.value = String(us.fov);
    };
    syncHudSliders();
    this.el.hudSettings.addEventListener('input', (e) => {
      e.stopPropagation();
      const inp = e.target as HTMLInputElement;
      const key = inp.dataset.hudSet;
      const val = Number(inp.value);
      if (key === 'effects') updateUserSettings((p) => ({ ...p, volume: { ...p.volume, effects: val / 100 } }));
      else if (key === 'music') updateUserSettings((p) => ({ ...p, volume: { ...p.volume, music: val / 100 } }));
      else if (key === 'mouseSensitivity') updateUserSettings((p) => ({ ...p, mouseSensitivity: val / 100 }));
      else if (key === 'fov') updateUserSettings((p) => ({ ...p, fov: val }));
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab' && !(e.target instanceof HTMLInputElement) && inPlay()) {
        e.preventDefault();
        this.full = true;
      }
      if (e.code === 'KeyM' && !e.repeat) {
        heistAudio.unlock();
        heistAudio.toggleMute();
      }
      if (e.code === 'KeyV' && !e.repeat) {
        if (this.canOpenWheel()) {
          this.openWheel();
        }
      }
      if (this.wheelOpen && e.code.startsWith('Digit')) {
        const idx = Number(e.code.slice(5)) - 1;
        const opt = CREW_WHEEL_OPTIONS[idx];
        if (opt && !(opt.cmd === 'jamCamera' && this.crewJamUsed)) {
          this.sendCrewCommand(opt.cmd);
          this.closeWheel();
        }
      }
    });
    window.addEventListener('blur', () => (this.full = false));
    // Andere Taste oder Controller: alle Hinweise neu beschriften
    onKeysChange(() => (this.lastKey = {}));
    window.addEventListener('keyup', (e) => {
      if (e.code === 'Tab') this.full = false;
      if (e.code === 'KeyV' && this.wheelOpen) {
        if (this.wheelSelectedCmd && !(this.wheelSelectedCmd === 'jamCamera' && this.crewJamUsed)) {
          this.sendCrewCommand(this.wheelSelectedCmd);
        }
        this.closeWheel();
      }
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.wheelOpen) return;
      if (inPlay()) {
        this.wheelCursorX += e.movementX;
        this.wheelCursorY += e.movementY;
        const dist = Math.hypot(this.wheelCursorX, this.wheelCursorY);
        if (dist > 110) {
          this.wheelCursorX = (this.wheelCursorX / dist) * 110;
          this.wheelCursorY = (this.wheelCursorY / dist) * 110;
        }
      } else {
        this.wheelCursorX = e.clientX - window.innerWidth / 2;
        this.wheelCursorY = e.clientY - window.innerHeight / 2;
      }
      this.updateWheelSelection();
    });
    this.el.crewWheel.addEventListener('click', (e) => {
      const seg = (e.target as HTMLElement).closest<HTMLElement>('[data-crew-cmd]');
      if (!seg) return;
      const cmd = seg.dataset.crewCmd as CrewCommand;
      if (cmd === 'jamCamera' && this.crewJamUsed) return;
      this.sendCrewCommand(cmd);
      this.closeWheel();
    });

    // Audio entsperren bei Klick ins Spielfeld; Pointer-Lock steuert main.ts über player.pointerLocked
    document.getElementById('game')?.addEventListener('click', () => heistAudio.unlock());
    document.addEventListener('pointerlockchange', () => this.syncLockHint());
    this.syncLockHint();

    const params = new URLSearchParams(location.search);
    if (params.has('test')) {
      this.el.fps.classList.remove('hidden');
      const tickFps = (now: number) => {
        this.fpsFrames++;
        const elapsed = now - this.fpsLastMs;
        if (elapsed >= 500) {
          const fps = Math.round((this.fpsFrames * 1000) / elapsed);
          const stats = getRenderStats();
          this.el.fps.textContent = stats.calls > 0 ? `${fps} FPS · ${stats.calls} Calls` : `${fps} FPS`;
          this.fpsFrames = 0;
          this.fpsLastMs = now;
        }
        requestAnimationFrame(tickFps);
      };
      requestAnimationFrame(tickFps);
    }
  }

  /** Optionaler Rücksprung-Handler aus dem Debriefing in den Unterschlupf (für main.ts). */
  setOnReturnToHideout(cb: () => void): void {
    this.onReturnToHideout = cb;
  }

  /** Nächster Schritt laut Wegweiser (setzt main.ts); null = nur die Ziele zeigen. */
  guideStep: GuideStep | null = null;
  /** Geschichte der Kampagne: Funksprüche im Einsatz und der Satz nach dem Erfolg. */
  story: { radio: StoryRadio; outro: string } | null = null;
  private radioTimer = 0;
  tip: { keys: string; text: string } | null = null;

  /** Zielmarke im Bild: Position in Bildschirmanteilen (0..1), am Rand festgehalten. */
  setWaypoint(p: { x: number; y: number; edge: boolean; angle: number; meters: number } | null): void {
    const el = this.el.waypoint;
    el.classList.toggle('hidden', !p);
    if (!p) return;
    el.style.transform = `translate(${(p.x * window.innerWidth).toFixed(1)}px, ${(p.y * window.innerHeight).toFixed(1)}px)`;
    el.classList.toggle('edge', p.edge);
    (el.firstElementChild as HTMLElement).style.transform = `translate(-50%, -50%) rotate(${p.edge ? p.angle : 0}rad)`;
    const text = `${Math.round(p.meters)} m`;
    if (el.lastElementChild!.textContent !== text) el.lastElementChild!.textContent = text;
  }

  /** Gefahr am Bildrand: 0 = ruhig, 1 = gleich erwischt. */
  setDanger(v: number): void {
    const o = v < 0.02 ? '0' : v.toFixed(2);
    if (this.el.danger.style.opacity !== o) this.el.danger.style.opacity = o;
  }

  private popMoney(text: string, big = false): void {
    const el = document.createElement('div');
    el.className = `money-pop${big ? ' big' : ''}`;
    el.textContent = text;
    el.style.top = `${this.el.moneyPops.childElementCount * 58}px`;
    this.el.moneyPops.appendChild(el);
    el.addEventListener('animationend', () => el.remove());
  }

  private syncLockHint(): void {
    const gameCanvas = document.getElementById('game');
    const startOpen = !this.el.start.classList.contains('hidden');
    const debriefOpen = !this.el.debrief.classList.contains('hidden');
    const locked = document.pointerLockElement === gameCanvas || padPlaying();
    this.el.lockHint.classList.toggle('hidden', locked || startOpen || debriefOpen);
  }

  showStart(visible: boolean): void {
    this.el.start.classList.toggle('hidden', !visible);
    if (visible && this.startedOnce) {
      this.el.overlayBadge.textContent = 'PAUSIERT';
      this.el.overlayTitle.textContent = 'PAUSE';
      this.el.overlaySub.textContent = 'Einsatz angehalten – Maus freigegeben';
      this.el.resumeBtn.textContent = 'Weiter spielen';
      this.el.restartBtn.classList.remove('hidden');
      this.el.overlayHint.textContent = 'Klicken zum Fortsetzen';
    }
    this.syncLockHint();
  }

  update(s: HeistSession, f: HeistFrame, stance: Stance): void {
    const dt = 1 / 60;
    if (!this.briefingMapBuilt) {
      this.briefingMapBuilt = true;
      this.el.briefingMap.innerHTML = this.renderBriefingMap(s.mission);
      this.el.overlaySub.textContent = `${s.mission.name} – Einsatz-Briefing`;
      this.el.briefingFacts.innerHTML = this.renderBriefingFacts(s);
    }
    if (f.events.length > 0) {
      heistAudio.processEvents(f.events, s);
      for (const e of f.events) {
        if (e.type === 'bagSecured') this.popMoney(`+${usd(e.value)}`);
        else if (e.type === 'contract') {
          if (e.state === 'offer') {
            // Neuer Auftrag: die Leiste selbst springt ins Auge
            this.el.contract.getAnimations().forEach((a) => a.cancel());
            this.el.contract.animate([{ transform: 'translateX(-100%)' }, { transform: 'translateX(24px)', offset: 0.6 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
          } else {
            this.stageBannerTimer = 3;
            this.stageBannerText = e.state === 'done' ? 'Funkauftrag geschafft' : 'Funkauftrag verpasst';
          }
          if (e.state === 'done') this.popMoney(`+${usd(e.reward)}`, true);
          heistAudio.ui(e.state === 'offer' ? 'move' : e.state === 'done' ? 'ok' : 'deny');
        }
        if (e.type === 'incident') {
          this.stageBannerTimer = 4.5;
          this.stageBannerText = e.text;
          heistAudio.ui('move');
        }
        if (e.type === 'playerHit') this.damageFlash = 1;
        else if (e.type === 'policeCall') {
          const me = (s.operatives.find((o) => o.index === s.viewIndex) ?? s.operatives[0]).pos;
          if (this.radioTimer <= 0 && Math.hypot(e.pos.x - me.x, e.pos.z - me.z) < 34) {
            this.callTimer = 2.6;
            this.showLine(e.by.replace(/ \d+$/, ''), callLine(e.call, e.by));
          }
        } else if (e.type === 'policeStage') {
          this.stageBannerTimer = 3.5;
          this.stageBannerText = `Polizei: ${e.name}`;
        } else if (e.type === 'timelockStarted') {
          this.stageBannerTimer = 3.0;
          this.stageBannerText = `Zeitschloss läuft: ${Math.ceil(e.duration)} s`;
        } else if (e.type === 'timelockDone') {
          this.stageBannerTimer = 3.0;
          this.stageBannerText = 'Tresortür entriegelt';
        } else if (e.type === 'getawayCalled') {
          this.getawayInitialDelay = Math.max(1, e.delay);
          this.stageBannerTimer = 3.2;
          this.stageBannerText = `${s.mission.id === 'm04-sektor4' ? 'Boot' : 'Fluchtwagen'} wird startklar gemacht: ${Math.ceil(e.delay)} s`;
        } else if (e.type === 'getawayReady') {
          this.stageBannerTimer = 3.5;
          this.stageBannerText = 'Startklar. Einsteigen und weg!';
        } else if (e.type === 'convoyArriving') {
          this.stageBannerTimer = 3.5;
          this.stageBannerText = 'Konvoi 7 fährt in den Tunnel ein';
        } else if (e.type === 'stripDeployed') {
          this.stageBannerTimer = 2.6;
          this.stageBannerText = 'Nagelband liegt';
        } else if (e.type === 'convoyStopped') {
          this.stageBannerTimer = 3.5;
          this.stageBannerText = 'Konvoi gestoppt, Besatzung steigt aus';
        } else if (e.type === 'jammerActive') {
          this.stageBannerTimer = 3.0;
          this.stageBannerText = 'Störsender aktiv, Funk verzögert';
        } else if (e.type === 'distressCall') {
          this.stageBannerTimer = 3.2;
          this.stageBannerText = s.jamDelay > 0 ? 'Notruf abgefangen' : 'Notruf abgesetzt, Polizei alarmiert';
        } else if (e.type === 'distressSilenced') {
          this.stageBannerTimer = 3.0;
          this.stageBannerText = 'Der Notruf ist verstummt';
        } else if (e.type === 'powerCut') {
          this.stageBannerTimer = 2.8;
          this.stageBannerText = 'Strom aus: Notlicht an, Kameras aus';
        } else if (e.type === 'bodyPickup') {
          this.stageBannerTimer = 2.0;
          this.stageBannerText = `Körper geschultert, [G] legt ihn ab`;
        } else if (e.type === 'bodyDrop') {
          this.stageBannerTimer = 1.6;
          this.stageBannerText = 'Körper abgelegt';
        } else if (e.type === 'lockdown') {
          this.stageBannerTimer = 3.5;
          this.stageBannerText = 'Rollgitter geschlossen';
        } else if (e.type === 'guardDistracted') {
          this.stageBannerTimer = 2.6;
          this.stageBannerText = `Wache abgelenkt`;
        } else if (e.type === 'forgerySwapped') {
          this.stageBannerTimer = 3.0;
          this.stageBannerText = 'Fälschung hängt, der Alarmkontakt merkt nichts';
        } else if (e.type === 'bagDamaged') {
          this.stageBannerTimer = 2.8;
          this.stageBannerText = `Beute beschädigt, noch ${usd(e.value)}`;
        } else if (e.type === 'sensorsDisabled') {
          this.stageBannerTimer = 2.8;
          this.stageBannerText = 'Sensoren ausgeschaltet';
        } else if (e.type === 'sweeperDisabled') {
          this.stageBannerTimer = 2.6;
          this.stageBannerText = `Sensor ausgeschaltet`;
        } else if (e.type === 'hackTraced') {
          this.stageBannerTimer = 3.4;
          this.stageBannerText = 'Hack zurückverfolgt: Alarm';
        } else if (e.type === 'challenged') {
          this.stageBannerTimer = 3.6;
          this.stageBannerText = e.guard === e.by ? `${e.by}: „He, Sie da!“ Raus aus dem Blick` : e.guard ? `Operator schickt ${e.guard} zu ${e.by}` : `Operator hat ${e.by} im Auge`;
        } else if (e.type === 'guardSurrendered') {
          this.stageBannerTimer = 3;
          this.stageBannerText = `${e.id} hebt die Hände: ${e.seconds} s zum Überwältigen`;
        } else if (e.type === 'scouted') {
          this.stageBannerTimer = 1.6;
          this.stageBannerText = `Ausgespäht: ${e.id}`;
        } else if (e.type === 'camerasJammed') {
          this.stageBannerTimer = 3;
          this.stageBannerText = !e.cameras.length
            ? 'Störsender: keine Kamera in Reichweite'
            : `${e.cameras.length} ${e.cameras.length === 1 ? 'Kamera' : 'Kameras'} für ${e.seconds} s ohne Bild${e.noticed ? ', eine Wache sieht nach' : ''}`;
        } else if (e.type === 'empDetonated') {
          this.stageBannerTimer = 3.0;
          this.stageBannerText = 'EMP gezündet, Elektronik ausgefallen';
        } else if (e.type === 'routeUnlocked') {
          this.stageBannerTimer = 3.4;
          this.stageBannerText = `Neuer Fluchtweg: ${e.label}`;
        } else if (e.type === 'noiseMasked') {
          this.stageBannerTimer = 2.6;
          this.stageBannerText = e.active ? 'Die Pressen laufen und übertönen dich' : 'Die Pressen stehen still, du bist wieder hörbar';
        } else if (e.type === 'searchParty' && !s.police.active) {
          this.stageBannerTimer = 2.4;
          this.stageBannerText = 'Suchtrupp unterwegs, wechsle die Stellung';
        } else if (e.type === 'policeIntel') {
          this.stageBannerTimer = 3.2;
          this.stageBannerText = 'Polizei hat dich geortet und rückt vor';
        } else if (e.type === 'crewUnreachable') {
          this.stageBannerTimer = 2.6;
          this.stageBannerText = 'Mara: „Da komme ich nicht hin.“';
        } else if (e.type === 'crewNoBag') {
          this.stageBannerTimer = 2.4;
          this.stageBannerText = 'Mara: „Hier liegt keine Tasche.“';
        } else if (e.type === 'crewPickedUp') {
          this.stageBannerTimer = 2.0;
          this.stageBannerText = 'Mara nimmt die Tasche';
        } else if (e.type === 'crewDelivered') {
          this.stageBannerTimer = 2.6;
          this.stageBannerText = 'Mara hat die Beute gesichert';
        } else if (e.type === 'crewSpotted') {
          this.stageBannerTimer = 3.2;
          this.stageBannerText = 'Mara wurde entdeckt';
        } else if (e.type === 'crewDowned') {
          this.stageBannerTimer = 3.6;
          this.stageBannerText = 'Mara liegt am Boden, [F] halten zum Wiederbeleben';
        } else if (e.type === 'crewRevived') {
          this.stageBannerTimer = 2.5;
          this.stageBannerText = 'Mara ist wieder auf den Beinen';
        } else if (e.type === 'crewJammed') {
          this.stageBannerTimer = 2.8;
          this.stageBannerText = `Mara stört eine Kamera: ${e.seconds} s aus`;
        } else if (e.type === 'crewJamFailed') {
          this.stageBannerTimer = 2.6;
          this.stageBannerText =
            e.reason === 'used' ? 'Mara: „Mein Störer ist verbraucht.“' : 'Mara: „Ich sehe keine aktive Kamera.“';
        } else if (e.type === 'shiftChange') {
          this.stageBannerTimer = 3.6;
          this.stageBannerText = 'Wachwechsel, die Nachtschicht kommt';
        } else if (e.type === 'glassBroken') {
          this.stageBannerTimer = 2.8;
          this.stageBannerText = 'Vitrine eingeschlagen, das war laut';
        } else if (e.type === 'glassCut') {
          this.stageBannerTimer = 2.2;
          this.stageBannerText = 'Vitrine lautlos aufgeschnitten';
        } else if (e.type === 'itemCloned') {
          this.stageBannerTimer = 2.8;
          this.stageBannerText = `Unbemerkt kopiert: ${ITEM_LABEL[e.item] ?? e.item}`;
        } else if (e.type === 'itemTaken') {
          this.stageBannerTimer = 2.6;
          this.stageBannerText = `Abgenommen: ${ITEM_LABEL[e.item] ?? e.item}`;
        } else if (e.type === 'dualKeyTurned') {
          this.stageBannerTimer = 2.8;
          this.stageBannerText = `Schlüssel gedreht: ${e.window.toFixed(1)} s für den zweiten`;
        } else if (e.type === 'dualKeyExpired') {
          this.stageBannerTimer = 2.6;
          this.stageBannerText = 'Zu langsam, beide Schlüssel noch einmal drehen';
        } else if (e.type === 'operativeDown') {
          this.stageBannerTimer = 3.8;
          const who = e.index === s.viewIndex ? 'Du bist' : `${getKoopPlayerName(e.index)} ist`;
          this.stageBannerText = `${who} am Boden, [F] halten zum Wiederbeleben`;
        } else if (e.type === 'operativeRevived') {
          this.stageBannerTimer = 2.8;
          const who = e.index === s.viewIndex ? 'Du bist' : `${getKoopPlayerName(e.index)} ist`;
          this.stageBannerText = `${who} wieder auf den Beinen`;
        } else if (e.type === 'waitingForCrew') {
          this.stageBannerTimer = 2.6;
          this.stageBannerText = `Warte auf die Crew: ${e.missing} fehlen noch`;
        } else if (e.type === 'unitDown' || e.type === 'guardKilled' || e.type === 'civilianKilled') {
          this.hitmarkerKind = 'kill';
          this.hitmarkerTimer = 0.32;
          heistAudio.playHitmarker('kill');
        } else if (e.type === 'shot' && e.by === 'player' && e.hit) {
          if (e.hit === 'shield') {
            if (this.hitmarkerKind !== 'kill' || this.hitmarkerTimer <= 0) {
              this.hitmarkerKind = 'shield';
              this.headKill = false;
              this.hitmarkerTimer = 0.22;
            }
          } else if (e.hit === 'guard' || e.hit === 'police' || e.hit === 'civilian') {
            if (this.hitmarkerKind !== 'kill' || this.hitmarkerTimer <= 0) {
              this.hitmarkerKind = e.head ? 'head' : 'hit';
              this.hitmarkerTimer = e.head ? 0.3 : 0.16;
              heistAudio.playHitmarker(this.hitmarkerKind);
            } else if (e.head) heistAudio.playHitmarker('head');
            this.headKill = !!e.head;
          }
        }
      }
    }
    heistAudio.tick(dt, s);

    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);
      this.el.hitmarker.classList.remove('hidden');
      this.el.hitmarker.className = `hitmarker hm-${this.hitmarkerKind}${this.headKill ? ' hm-crit' : ''}`;
    } else {
      this.el.hitmarker.classList.add('hidden');
    }

    if (s.elapsed > 0.2) this.startedOnce = true;

    // ── Blend- & Treffer-Overlays ───────────────────────────────────────────
    const flashOpacity = Math.min(1, s.player.flashed / 2);
    this.el.flash.style.opacity = flashOpacity > 0.005 ? flashOpacity.toFixed(3) : '0';

    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);
    }
    const lowHpPulse =
      s.player.maxHealth > 0 && s.player.health / s.player.maxHealth < 0.35 && s.player.alive
        ? 0.18 + 0.1 * Math.sin(performance.now() / 220)
        : 0;
    const dmgOpacity = Math.min(0.85, Math.max(this.damageFlash * 0.72, lowHpPulse));
    this.el.damage.style.opacity = dmgOpacity > 0.005 ? dmgOpacity.toFixed(3) : '0';

    // ── Eskalations-Banner (kurz eingeblendet bei neuer Polizeistufe) ───────
    this.radioTimer -= dt;
    const said = this.story?.radio.update(dt, { completed: s.completed, loud: s.status === 'loud', done: s.requiredDone(), elapsed: s.elapsed });
    if (said) {
      this.radioTimer = this.callTimer = StoryRadio.seconds(said.text);
      this.showLine(said.by, said.text);
      heistAudio.radio(said.text, said.by);
    }
    if (this.callTimer > 0) {
      this.callTimer -= dt;
      if (this.callTimer <= 0) this.el.callLine.classList.add('hidden');
    }
    if (this.stageBannerTimer > 0) {
      this.stageBannerTimer = Math.max(0, this.stageBannerTimer - dt);
      this.el.stageBanner.classList.remove('hidden');
      this.el.stageBanner.classList.toggle('bad', /polizei|police|alarm|entdeckt|spotted|reported|am boden|\bdown\b|gitter|shutters|geortet|located|suchtrupp|search team/i.test(this.stageBannerText));
      this.el.stageBanner.classList.toggle('leaving', this.stageBannerTimer < 0.35);
      this.set('stageBanner', esc(this.stageBannerText));
    } else {
      this.el.stageBanner.classList.add('hidden');
    }

    // ── Ziele ───────────────────────────────────────────────────────────────
    const shownObjectives = this.full ? s.mission.objectives : s.mission.objectives.filter((o) => !o.optional && !s.completed.has(o.id)).slice(0, 1);
    const objectives = shownObjectives
      .map((o) => {
        const done = s.completed.has(o.id);
        const cls = done ? 'done' : o.optional ? 'optional' : '';
        return `<li class="${cls}">${this.full ? `<span class="mark">${done ? '✓' : '○'}</span>` : ''}<span>${esc(o.label)}${o.optional ? ' <em>(optional)</em>' : ''}</span></li>`;
      })
      .join('');
    const exInfo = this.extractionInfo(s.mission.id);
    const required = s.requiredDone();
    let extractNextLine = '';
    if (required) {
      const altRoutes = s.activeRoutes();
      if (altRoutes.length > 0) {
        const names = altRoutes.map((r) => esc(r.label)).join(' / ');
        extractNextLine = `<li class="extract-next">Raus hier: ${names} oder Hauptausgang</li>`;
      } else if (s.getawayReady) {
        extractNextLine = `<li class="extract-next">Zum Fluchtpunkt: ${esc(exInfo.spot)}</li>`;
      } else if (s.getawayRemaining !== null && s.getawayRemaining > 0) {
        extractNextLine = `<li class="extract-next">Durchhalten, bis der Motor läuft</li>`;
      } else {
        extractNextLine = `<li class="extract-next">${esc(exInfo.what)} ${esc(exInfo.where)} startklar machen</li>`;
      }
    }
    const tabHint = !this.full && s.elapsed < 15 ? '<li class="tab-hint"><kbd>Tab</kbd> Übersicht</li>' : '';
    const step = this.guideStep;
    const now = !this.full && step ? `<li class="now-step">${step.key ? `<kbd>${step.key}</kbd>` : ''}<span>${esc(step.text)}${step.key && step.how ? ` <small>${step.how}</small>` : ''}</span></li>` : null;
    this.set('objectives', `${this.full ? '<h3>Ziele</h3>' : ''}<ul>${now ?? objectives + extractNextLine}${tabHint}</ul>`);
    const job = s.contracts?.active;
    this.set('contract', job ? `<b>Funkauftrag</b><span>${esc(job.label)}</span><em>${job.goal > 1 && job.kind !== 'leise' ? `${job.progress} von ${job.goal}, ` : ''}${Math.ceil(job.remaining)} s</em><strong>+${usd(job.reward)}</strong>` : '');
    this.el.objectives.classList.toggle('slim', !this.full);

    // ── Status & Zeit ───────────────────────────────────────────────────────
    const left = s.timeLimit !== null ? Math.max(0, s.timeLimit - s.elapsed) : null;
    this.set('status', left !== null ? `Noch ${fmtTime(left)}` : `${STATUS_LABEL[s.status]}${this.full ? ` ${fmtTime(s.elapsed)}` : ''}`);
    this.el.status.className = `panel status ${left !== null && left < 60 ? 'loud' : s.status === 'loud' && left !== null ? 'stealth' : s.status}`;
    // Unentdeckt und ohne Uhr gibt es nichts zu melden; im Alarm steht alles im Polizei-Feld
    this.el.status.classList.toggle('hidden', !this.full && left === null && (s.status === 'stealth' || s.police.active));

    // ── Polizei-Eskalation & Verhandlung ────────────────────────────────────
    if (s.police.active) {
      this.el.policeBox.classList.remove('hidden');
      const next = s.police.secondsToNextStage;
      const stageCls = s.police.stage >= 3 ? 'assault' : 'waiting';
      this.el.policeBox.className = `panel police-box ${stageCls}`;
      const units = s.police.aliveUnits().length;
      const nextLine = `${units} ${units === 1 ? 'Einheit' : 'Einheiten'}${next !== null ? `, nächste Stufe in ${Math.ceil(next)} s` : ''}`;
      const negoLine =
        s.police.assaultDelay > 0 && s.police.stage < 3
          ? `<div class="nego-pill">Verhandlung aktiv: +${Math.round(s.police.assaultDelay)} s</div>`
          : '';
      this.set(
        'policeBox',
        s.police.stage === 0
          ? `<div class="police-title"><span>Alarm: Polizei kommt</span><strong>${Math.ceil(next ?? 0)} s</strong></div><div class="track"><div class="fill" style="width:${Math.round(Math.min(1, (next ?? 0) / Math.max(1, s.police.cfg.arrival)) * 100)}%"></div></div>`
          : `<div class="police-title">Polizei: ${esc(s.police.stageName)}</div>${this.full || s.police.assaultDelay > 0 ? `<div class="police-sub">${nextLine}</div>` : ''}${negoLine}`,
      );
    } else {
      this.el.policeBox.classList.add('hidden');
    }

    // ── Konvoi-Status & Notruf-Countdown (Mission 2) ────────────────────────
    if (s.convoy) {
      const waiting = s.convoy.vehicles.every((v) => v.state === 'waiting');
      const moving = s.convoy.vehicles.some((v) => v.state === 'driving' || v.state === 'braking');
      if (waiting) {
        const rem = Math.max(0, s.convoy.def.startDelay - s.elapsed);
        const urgent = rem <= 10 && !s.convoy.stripDeployed;
        this.el.convoyBox.classList.remove('hidden');
        this.el.convoyBox.className = `panel convoy-box ${urgent ? 'urgent' : ''}`;
        this.set(
          'convoyBox',
          `<div class="cv-row"><span>Konvoi in</span><strong>${Math.ceil(rem)} s</strong></div>` +
            `<div class="cv-sub">${s.convoy.stripDeployed ? '✓ Nagelband liegt bereit' : 'Nagelband auf Fahrbahn legen!'}</div>`,
        );
      } else if (moving) {
        this.el.convoyBox.classList.remove('hidden');
        this.el.convoyBox.className = 'panel convoy-box incoming';
        this.set(
          'convoyBox',
          `<div class="cv-row"><span>Konvoi 7</span><strong>kommt</strong></div>` +
            `<div class="cv-sub">${s.convoy.stripDeployed ? 'Fahrzeuge bremsen am Nagelband…' : 'Kein Nagelband gelegt!'}</div>`,
        );
      } else if (s.distressIn !== null && s.distressIn > 0) {
        this.el.convoyBox.classList.remove('hidden');
        this.el.convoyBox.className = 'panel convoy-box urgent';
        this.set(
          'convoyBox',
          `<div class="cv-row"><span>Notruf der Besatzung in</span><strong>${Math.ceil(s.distressIn)} s</strong></div>` +
            `<div class="cv-sub">${s.jamDelay > 0 ? `Störsender verzögert +${s.jamDelay} s` : 'Besatzung ausschalten oder Deckung suchen!'}</div>`,
        );
      } else {
        this.el.convoyBox.classList.add('hidden');
      }
    } else {
      this.el.convoyBox.classList.add('hidden');
    }

    // ── Störsender & verzögerte Funk-Alarme ─────────────────────────────────
    if (s.jamDelay > 0) {
      this.el.jammerBox.classList.remove('hidden');
      const delayedHtml =
        s.delayedAlarms.length > 0
          ? s.delayedAlarms
              .slice(0, 2)
              .map((a) => `<div class="jm-delayed">Funkspruch blockiert: <strong>${Math.ceil(a.remaining)} s</strong></div>`)
              .join('')
          : '<div class="jm-sub">Funk-Alarme +60 s verzögert · Keine Pager</div>';
      this.set(
        'jammerBox',
        `<div class="jm-row"><span>Störsender aktiv</span><strong>+${s.jamDelay} s</strong></div>${delayedHtml}`,
      );
    } else {
      this.el.jammerBox.classList.add('hidden');
    }

    // ── Fluchtwagen- / Fluchtpunkt-Phase (im Lautmodus) ──────────────────────
    if (s.status === 'loud' && (required || s.getawayRemaining !== null)) {
      this.el.getawayBox.classList.remove('hidden');
      if (s.getawayReady) {
        this.el.getawayBox.className = 'panel getaway-box ready';
        this.set(
          'getawayBox',
          `<div class="gw-row"><span>${esc(exInfo.what)}</span><strong>startklar</strong></div>` +
            `<div class="gw-sub">${required ? 'Einsteigen: [F] halten' : 'Wartet auf dich'}</div>`,
        );
      } else if (s.getawayRemaining !== null && s.getawayRemaining > 0) {
        const pctGw = Math.max(0, Math.min(100, Math.round((1 - s.getawayRemaining / this.getawayInitialDelay) * 100)));
        this.el.getawayBox.className = 'panel getaway-box incoming';
        this.set(
          'getawayBox',
          `<div class="gw-row"><span>${esc(exInfo.what)} startklar in</span><strong>${Math.ceil(s.getawayRemaining)} s</strong></div>` +
            `<div class="track"><div class="fill" style="width:${pctGw}%"></div></div>` +
            `<div class="gw-sub">Halte die Polizei ${esc(exInfo.where)} auf</div>`,
        );
      } else {
        this.el.getawayBox.className = 'panel getaway-box call';
        this.set(
          'getawayBox',
          `<div class="gw-row"><span>${esc(exInfo.what)}</span><strong>Motor aus</strong></div>` +
            `<div class="gw-sub">${esc(exInfo.where[0].toUpperCase() + exInfo.where.slice(1))} [F] halten zum Starten</div>`,
        );
      }
    } else {
      this.el.getawayBox.classList.add('hidden');
    }

    // ── Zeitschloss-Countdown (Tresor) ──────────────────────────────────────
    if (s.timelocks.length > 0) {
      const tl = s.timelocks[0];
      const tlPct = tl.duration > 0 ? Math.max(0, Math.min(100, Math.round((1 - tl.remaining / tl.duration) * 100))) : 100;
      const urgent = tl.remaining <= 5;
      this.el.timelockBox.classList.remove('hidden');
      this.el.timelockBox.className = `panel timelock-box ${urgent ? 'almost' : ''}`;
      this.set(
        'timelockBox',
        `<div class="tl-row"><span>${esc(tl.label ?? 'Zeitschloss')}</span><strong>${fmtTime(Math.ceil(tl.remaining))}</strong></div>` +
          `<div class="track"><div class="fill" style="width:${tlPct}%"></div></div>` +
          `<div class="tl-sub">${urgent ? 'Gleich fertig' : 'Ungesehen bleiben, bis es fertig ist'}</div>`,
      );
    } else {
      this.el.timelockBox.classList.add('hidden');
    }

    // ── Zwei-Schlüssel-Countdown (Privatbank Vandenberg, A10) ───────────────
    const activeDual = [...s.dualKeys.values()].find((dk) => dk.remaining > 0);
    if (activeDual) {
      const pctDk = Math.max(0, Math.min(100, Math.round((activeDual.remaining / activeDual.window) * 100)));
      this.el.dualKeyBox.classList.remove('hidden');
      this.set(
        'dualKeyBox',
        `<div class="dk-row"><span>Zweiter Schlüssel</span><strong>${activeDual.remaining.toFixed(1)} s</strong></div>` +
          `<div class="track"><div class="fill" style="width:${pctDk}%"></div></div>` +
          `<div class="dk-sub">Jetzt schnell zum anderen Schlüsselterminal sprinten!</div>`,
      );
    } else {
      this.el.dualKeyBox.classList.add('hidden');
    }

    // ── Kamera- & Strom-Status ──────────────────────────────────────────────
    const totalCams = s.cameras.length;
    const activeCams = s.cameras.filter((c) => c.state !== 'off').length;
    const alarmedCam = s.cameras.some((c) => c.state === 'alarmed');
    const camCls = alarmedCam ? 'alarmed' : activeCams === 0 || !s.powerOn ? 'off' : 'active';
    const powerTag = !s.powerOn ? ' , Strom aus' : '';
    const camText =
      totalCams === 0
        ? `Keine Kameras${powerTag}`
        : alarmedCam
          ? `Kamera hat dich gemeldet${powerTag}`
          : activeCams === 0
            ? `Kameras aus${powerTag}`
            : `Kameras: ${activeCams} von ${totalCams} an${powerTag}`;
    this.el.camStatus.className = `panel cam-status ${camCls}`;
    this.set('camStatus', `<span class="cam-dot"></span>${camText}`);
    this.el.camStatus.classList.toggle('hidden', !this.full && !alarmedCam);

    // ── Gesicherte Beute ────────────────────────────────────────────────────
    const maxLoot = s.maxLoot();
    const pct = maxLoot > 0 ? Math.min(100, Math.round((s.securedLoot / maxLoot) * 100)) : 0;
    if (s.securedLoot > this.lastSecuredLoot) {
      this.lastSecuredLoot = s.securedLoot;
      this.lootUntil = s.elapsed + 5;
      this.el.lootBox.classList.remove('flash');
      void this.el.lootBox.offsetWidth;
      this.el.lootBox.classList.add('flash');
    }
    this.set(
      'lootBox',
      `<div class="loot-row"><span>Gesicherte Beute</span><strong>${usd(s.securedLoot)}</strong></div>` +
        `<div class="loot-sub">von ${usd(maxLoot)} (${pct} %)</div>` +
        `<div class="track"><div class="fill" style="width:${pct}%"></div></div>`,
    );

    this.el.lootBox.classList.toggle('hidden', !this.full && s.elapsed > this.lootUntil);

    // ── Bohrer-Status ───────────────────────────────────────────────────────
    const activeDrills = s.drills.filter((d) => !d.done);
    if (activeDrills.length > 0) {
      const anyJam = activeDrills.some((d) => d.jammed);
      this.el.drillBox.classList.remove('hidden');
      this.el.drillBox.className = `panel drill-box ${anyJam ? 'jammed' : ''}`;
      const html = activeDrills
        .map((d) => {
          const dp = Math.round(d.progress * 100);
          const isThermite = d.cfg.noiseRadius >= 14;
          const isTorch = !isThermite && d.cfg.jamMin > 1000;
          const title = isThermite
            ? 'Thermit brennt'
            : isTorch
              ? 'Schneidbrenner läuft'
              : d.jammed
                ? 'Bohrer klemmt'
                : 'Bohrer läuft';
          const fillCls = isThermite ? 'thermite' : isTorch ? 'torch' : '';
          return (
            `<div class="drill-row"><span>${title}</span><strong>${dp} %</strong></div>` +
            `<div class="track"><div class="fill ${fillCls}" style="width:${dp}%"></div></div>` +
            (d.jammed ? '<div class="drill-hint">Zum Bohrer &amp; [F] halten</div>' : '')
          );
        })
        .join('');
      this.set('drillBox', html);
    } else {
      this.el.drillBox.classList.add('hidden');
    }

    // ── Pager-Countdown ─────────────────────────────────────────────────────
    if (s.pager && !s.pager.answered) {
      const urgent = s.pager.timeLeft < 3;
      const ratio = Math.max(0, Math.min(1, s.pager.timeLeft / s.tuning.pagerWindow));
      const overLimit = s.pagersUsed >= s.maxPagers;
      this.el.pager.classList.remove('hidden');
      this.el.pager.classList.toggle('urgent', urgent);
      this.set(
        'pager',
        `<div class="pager-head">Pager klingelt (${s.pagersUsed} von ${s.maxPagers} beantwortet)</div>` +
          `<div class="pager-time">${s.pager.timeLeft.toFixed(1)} s</div>` +
          `<div class="pager-sub">${overLimit ? 'Die Zentrale ist misstrauisch!' : 'Zum Bewusstlosen & [F] gedrückt halten'}</div>` +
          `<div class="pager-track"><div class="pager-fill" style="width:${(ratio * 100).toFixed(1)}%"></div></div>`,
      );
    } else {
      this.el.pager.classList.add('hidden');
    }

    // ── Entdeckung + Richtungspfeil ─────────────────────────────────────────
    let maxDet = 0;
    let threatPos: { x: number; z: number } | null = null;
    let threatName = '';

    for (const g of s.guards) {
      if (g.state === 'down') continue;
      const d = g.state === 'alarmed' ? 1 : g.detection;
      if (d > maxDet) {
        maxDet = d;
        threatPos = g.pos;
        threatName = g.id;
      }
    }
    for (const c of s.cameras) {
      if (c.state === 'off') continue;
      const d = c.state === 'alarmed' ? 1 : c.detection;
      if (d > maxDet) {
        maxDet = d;
        threatPos = c.pos;
        threatName = c.id;
      }
    }
    for (const civ of s.civilians) {
      if (!civ.alive || civ.gone || civ.state === 'tied') continue;
      const d = civ.state === 'toAlarm' ? 1 : civ.detection;
      if (d > maxDet) {
        maxDet = d;
        threatPos = civ.pos;
        threatName = civ.state === 'toAlarm' ? `${civ.id} rennt zum Alarm!` : civ.id;
      }
    }
    for (const sw of s.sweepers) {
      if (!sw.active) continue;
      const d = sw.spotted ? 1 : sw.detection;
      if (d > maxDet) {
        maxDet = d;
        threatPos = sw.pos;
        threatName = sw.id;
      }
    }

    this.el.detection.classList.toggle('hidden', maxDet < 0.01 || s.status !== 'stealth');
    if (maxDet >= 0.01) {
      this.el.detLabel.textContent = maxDet >= 1 ? `Entdeckt (${threatName})` : `Verdacht: ${threatName}`;
      this.el.detFill.style.width = `${(maxDet * 100).toFixed(0)}%`;
      this.el.detFill.style.background = maxDet >= 0.75 ? '#e5341d' : '#ffd400';
    }

    const pose = getActiveCameraPose();
    if (threatPos && pose && maxDet >= 0.04 && s.status === 'stealth') {
      const dx = threatPos.x - pose.x;
      const dz = threatPos.z - pose.z;
      const fwdAngle = Math.atan2(pose.forwardX, pose.forwardZ);
      const targetAngle = Math.atan2(dx, dz);
      const deg = ((fwdAngle - targetAngle) * 180) / Math.PI;
      this.el.threatRing.classList.remove('hidden');
      this.el.threatRing.style.transform = `translate(-50%, -50%) rotate(${deg.toFixed(1)}deg)`;
      const color = maxDet >= 0.75 ? '#e5341d' : '#ffd400';
      this.el.threatArrow.style.color = color;
      this.el.threatArrow.style.opacity = `${(0.45 + maxDet * 0.55).toFixed(2)}`;
    } else {
      this.el.threatRing.classList.add('hidden');
    }

    // Beim Zielen übernimmt das Zielbild der Waffe
    const scoped = s.player.aiming;
    this.el.crosshair.classList.toggle('hidden', scoped);

    // ── 3D-Fokus-Indikator in der Welt synchronisieren ──────────────────────
    setFocusedTarget(s.minigame ? { kind: 'none' } : f.focus);

    // ── Dietrich- / Hacking-Minispiel (hat Vorrang vor normalem Interaktions-Prompt)
    const mg = s.minigame;
    if (mg) {
      const isHack = mg.kind === 'hack';
      this.el.lockpick.classList.remove('hidden');
      this.el.lockpick.classList.toggle('hack-mode', isHack);
      this.el.prompt.classList.add('hidden');
      const [wStart, wEnd] = mg.window;
      const inWindow = mg.indicator >= wStart && mg.indicator <= wEnd;
      const pinsHtml = Array.from(
        { length: mg.pins },
        (_, i) => `<span class="lp-pin ${i < mg.pinsSet ? 'set' : ''}"></span>`,
      ).join('');
      const traceHtml =
        isHack && Number.isFinite(mg.maxMisses)
          ? `<div class="lp-trace ${mg.misses >= mg.maxMisses - 1 ? 'warn' : ''}">Rückverfolgung: <strong>${mg.misses}/${mg.maxMisses}</strong> Fehler</div>`
          : '';
      this.set(
        'lockpick',
        `<div class="lp-head"><span>${isHack ? 'Hack' : 'Dietrich'}</span><div class="lp-pins">${pinsHtml}</div><span>${mg.pinsSet}/${mg.pins}</span></div>` +
          `<div class="lp-track">` +
          `<div class="lp-window" style="left:${(wStart * 100).toFixed(1)}%;width:${((wEnd - wStart) * 100).toFixed(1)}%"></div>` +
          `<div class="lp-needle ${inWindow ? 'hit' : ''}" style="left:${(mg.indicator * 100).toFixed(1)}%"></div>` +
          `</div>` +
          traceHtml +
          `<div class="lp-hint"><kbd>F</kbd> drücken, wenn der Zeiger im ${isHack ? 'cyanfarbenen' : 'grünen'} Feld ist</div>`,
      );
    } else {
      this.el.lockpick.classList.add('hidden');
      // ── Interaktions-Prompt mit eindeutigem Ziel-Tag & SVG-Fortschritt ────
      if (f.focus.kind === 'none') {
        this.el.prompt.classList.add('hidden');
      } else {
        this.el.prompt.classList.remove('hidden');
        const focus = f.focus;
        const locked = focus.kind === 'locked';
        const targetTag = describeTarget(focus.target.id, s);
        this.el.prompt.classList.toggle('locked', locked);
        if (focus.kind === 'locked') {
          this.set(
            'prompt',
            `<div class="prompt-target">ZIEL: ${esc(targetTag)}</div>` +
              `<div class="prompt-locked">Benötigt: ${esc(ITEM_LABEL[focus.missing] ?? focus.missing)}</div>`,
          );
        } else {
          const dashOffset = (RING_CIRCUMFERENCE * (1 - f.holdRatio)).toFixed(2);
          const activeRing = f.holdRatio > 0.005 ? 'active' : '';
          const html =
            `<div class="prompt-target">ZIEL: ${esc(targetTag)}</div>` +
            `<div class="prompt-row">` +
            `<div class="ring-wrap ${activeRing}">` +
            `<svg viewBox="0 0 44 44" width="44" height="44">` +
            `<circle class="ring-bg" cx="22" cy="22" r="19" />` +
            `<circle class="ring-fg" cx="22" cy="22" r="19" stroke-dasharray="${RING_CIRCUMFERENCE.toFixed(2)}" stroke-dashoffset="${dashOffset}" />` +
            `</svg><span class="key-circle">F</span></div>` +
            `<div class="prompt-label">${esc(focus.target.label)}<small>${f.holdRatio > 0.01 ? `${Math.round(f.holdRatio * 100)} %` : 'gedrückt halten'}</small></div>` +
            `</div>`;
          this.set('prompt', html);
        }
      }
    }

    // ── Koop-Mitspieler-Leisten & Briefing-Hinweis „Partie läuft bereits“ (A36) ─
    const isKoop = s.operatives.length > 1;
    this.el.koopRunningBanner.classList.toggle('hidden', !isKoop);
    if (isKoop) {
      const mates = s.operatives.filter((o) => o.index !== s.viewIndex);
      const rows = mates
        .map((o) => {
          const name = getKoopPlayerName(o.index);
          const color = KOOP_COLOR_HEX[o.index % KOOP_COLOR_HEX.length];
          const hp = Math.max(0, Math.ceil(o.state.health));
          const maxHp = Math.max(1, o.state.maxHealth);
          const pct = Math.max(0, Math.min(100, (o.state.health / maxHp) * 100));
          const hpCls = !o.alive || pct <= 30 ? 'critical' : pct <= 60 ? 'warn' : 'ok';
          const statusBadge = o.gone
            ? '<span class="km-pill">Nicht verbunden</span>'
            : !o.alive
            ? '<span class="km-pill down">Am Boden, [F]</span>'
            : o.carried
              ? `<span class="km-pill bag">${esc(LOOT_KINDS[o.carried.kind].label)}</span>`
              : o.carriedBody
                ? '<span class="km-pill body">Körper</span>'
                : '<span class="km-pill ok">Bereit</span>';
          return `<div class="km-row ${!o.alive ? 'down' : ''}">
            <div class="km-top">
              <span class="km-name"><i class="km-dot" style="background:${color}"></i>${esc(name)}</span>
              ${statusBadge}
            </div>
            <div class="km-hp-row"><small>HP ${hp}</small><div class="track"><div class="fill ${hpCls}" style="width:${pct.toFixed(0)}%"></div></div></div>
          </div>`;
        })
        .join('');
      this.el.koopCrewBox.classList.remove('hidden');
      this.set('koopCrewBox', `<div class="km-head">Crew (${s.operatives.length} Spieler)</div>${rows}`);

      const downedMate = mates.find((o) => !o.alive && !o.gone);
      const focusedOwnRevive = f.focus.kind === 'ready' && f.focus.target.id.startsWith('revive:op');
      if (downedMate && !focusedOwnRevive) {
        this.el.crewReviveBanner.classList.remove('hidden');
        this.set(
          'crewReviveBanner',
          `${esc(getKoopPlayerName(downedMate.index).toUpperCase())} KAMPFUNFÄHIG – hingehen &amp; <kbd>F</kbd> halten zum Wiederbeleben`,
        );
      } else if (!s.crew) {
        this.el.crewReviveBanner.classList.add('hidden');
      }
    } else {
      this.el.koopCrewBox.classList.add('hidden');
    }

    // ── Komplizin Mara Status & Entdeckungsbalken (unten links, A25) ──────
    this.hasCrew = Boolean(s.crew);
    this.crewDown = Boolean(s.crew?.down);
    this.crewJamUsed = s.crewJamUsed;
    this.minigameActive = Boolean(s.minigame);
    if (this.wheelOpen && (!this.hasCrew || this.crewDown || this.minigameActive)) {
      this.closeWheel();
    }
    if (s.crew) {
      const c = s.crew;
      this.el.crewBox.classList.remove('hidden');
      this.el.crewBox.classList.toggle('down', c.down);
      const stateLabel = c.down ? 'Am Boden' : c.upright ? 'Holt auf' : CREW_STATE_LABEL[c.state];
      const stateCls = c.down ? 'down' : c.state === 'carry' || c.state === 'fetch' ? 'carry' : c.state === 'hold' ? 'hold' : 'follow';
      const hpPctCrew = Math.max(0, Math.min(100, c.health));
      const hpClsCrew = hpPctCrew <= 30 ? 'critical' : hpPctCrew <= 60 ? 'warn' : 'ok';
      const expPct = Math.max(0, Math.min(100, Math.round(c.exposure * 100)));
      const expColor = expPct >= 75 ? '#e5341d' : '#ffd400';
      const bagHtml = c.bag
        ? `<div class="crew-bag">Tasche: ${esc(LOOT_KINDS[c.bag.kind].label)} (${usd(c.bag.value)})</div>`
        : '';
      const jammedCam = s.cameras.find((cam) => cam.jammedFor > 0);
      const jamHtml = jammedCam && s.crewJamUsed
        ? `<span class="crew-jam active">Störung: ${Math.ceil(jammedCam.jammedFor)} s</span>`
        : s.crewJamUsed
          ? '<span class="crew-jam used">Störer verbraucht</span>'
          : '<span class="crew-jam ready">Störer bereit</span>';
      const footHtml = c.down
        ? '<div class="crew-down-hint">Hingehen &amp; <kbd>F</kbd> halten</div>'
        : `<div class="crew-sub-row">${jamHtml}<span class="crew-cmd-hint"><kbd>V</kbd> Befehle</span></div>`;

      this.set(
        'crewBox',
        `<div class="crew-head"><span class="crew-name">${esc(c.name)}</span><span class="crew-state ${stateCls}">${stateLabel}</span></div>` +
          bagHtml +
          `<div class="crew-bars">` +
          `<div class="crew-bar-row"><small>HP ${Math.ceil(c.health)}</small><div class="track"><div class="fill ${hpClsCrew}" style="width:${hpPctCrew}%"></div></div></div>` +
          `<div class="crew-bar-row"><small>Tarnung</small><div class="track"><div class="fill" style="width:${expPct}%;background:${expColor}"></div></div></div>` +
          `</div>` +
          footHtml,
      );
      const showReviveBanner = c.down && !(f.focus.kind === 'ready' && f.focus.target.id === 'revive:crew');
      if (showReviveBanner) {
        this.set('crewReviveBanner', 'Mara liegt am Boden: hingehen &amp; <kbd>F</kbd> halten zum Wiederbeleben');
      }
      this.el.crewReviveBanner.classList.toggle('hidden', !showReviveBanner);
    } else {
      this.el.crewBox.classList.add('hidden');
      if (!isKoop) this.el.crewReviveBanner.classList.add('hidden');
    }

    // ── Getragene Beute / Getragener Körper (A31) ──────────────────────────
    if (s.carried) {
      const info = LOOT_KINDS[s.carried.kind];
      const heavy = !info.canSprint;
      const speedPct = Math.round(s.speedMultiplier() * 100);
      const fragileTag = s.carried.fragile ? ' <span class="fragile-pill">Zerbrechlich</span>' : '';
      this.el.carry.classList.remove('hidden');
      this.el.carry.className = `panel carry-box ${s.carried.kind}`;
      this.set(
        'carry',
        `<div class="carry-title">${esc(info.label.toUpperCase())} · ${usd(s.carried.value)}${fragileTag}</div>` +
          `<div class="carry-meta">Tempo: ${speedPct} %${heavy ? ' · Kein Sprint' : ''}${s.carried.fragile ? ' · Abwerfen −25 %' : ''} · <kbd>G</kbd> ablegen</div>`,
      );
    } else if (s.carriedBody) {
      const speedPct = Math.round(s.speedMultiplier() * 100);
      this.el.carry.classList.remove('hidden');
      this.el.carry.className = 'panel carry-box body';
      this.set(
        'carry',
        `<div class="carry-title">Körper geschultert</div>` +
          `<div class="carry-meta">Tempo: ${speedPct} % · Kein Sprint · <kbd>G</kbd> ablegen</div>`,
      );
    } else {
      this.el.carry.classList.add('hidden');
    }

    // ── Lebensbalken & Geiseln/Kabelbinder (unten links) ────────────────────
    const hpPct = Math.max(0, Math.min(100, (s.player.health / s.player.maxHealth) * 100));
    const hpCls = hpPct <= 30 ? 'critical' : hpPct <= 60 ? 'warn' : 'ok';
    this.set(
      'vitals',
      `<div class="vitals-row"><strong>${Math.ceil(s.player.health)}</strong><div class="track hp-track"><div class="fill ${hpCls}" style="width:${hpPct.toFixed(1)}%"></div></div></div>`,
    );

    // ── Haltung, echte Lichtzone (`session.lightAt`), Inventar & Pager ──────
    const inv = [...s.inventory].map((i) => ITEM_LABEL[i] ?? i).join(', ') || '—';
    const light = pose ? s.lightAt({ x: pose.x, y: 1, z: pose.z }) : s.mission.ambientLight;
    const isBright = light >= 0.55;
    const lightBadge = !s.powerOn
      ? '<span class="light-pill poweroff">Notlicht</span>'
      : isBright
        ? '<span class="light-pill bright">Hell</span>'
        : '<span class="light-pill dark">Schatten</span>';
    const audioBadge = heistAudio.isMuted ? ' · Ton: AUS [M]' : '';
    const p0 = s.player;
    let socialBadge = '';
    if (s.mission.socialZones && s.mission.socialZones.length > 0 && s.status === 'stealth') {
      if (s.blendedIn) {
        socialBadge = '<span class="social-pill ok">Unauffällig</span>';
      } else {
        const why = s.carried ? 'Beute' : s.handSlot && !p0.unarmed ? 'Waffe' : stance !== 'stand' ? (stance === 'crouch' ? 'Geduckt' : 'Sprint') : 'Sperrzone';
        socialBadge = `<span class="social-pill warn">Auffällig (${why})</span>`;
      }
    }
    const uniformBadge = s.inventory.has('uniform') ? ' <span class="uniform-pill">Uniform</span>' : '';
    const noiseMaskedBadge =
      pose && s.noiseMaskedAt({ x: pose.x, y: 1, z: pose.z })
        ? ' <span class="noise-pill">Übertönt</span>'
        : '';
    this.set(
      'info',
      this.full
        ? `<div class="info-top"><span class="light-pill dark">${STANCE_LABEL[stance]}</span>${lightBadge} ${socialBadge}${uniformBadge}${noiseMaskedBadge}</div>` +
          `<div class="info-sub">Dabei: ${esc(inv)}. Pager ${s.pagersUsed} von ${s.maxPagers}${audioBadge}</div>`
        : s.status === 'stealth' ? `<div class="info-top">${lightBadge}${socialBadge}${uniformBadge}${noiseMaskedBadge}</div>` : '',
    );

    // ── Waffe, Munition, Nachladen, Kabelbinder & Geiseln (unten rechts) ────
    const p = s.player;
    const reloading = p.reloading > 0;
    const magRatio = p.magazine > 0 ? Math.round((p.ammo / p.magazine) * 100) : 0;
    const lowAmmo = p.ammo <= 3 && !reloading;
    const reloadHtml = reloading
      ? `<div class="reload-bar"><div class="reload-fill" style="width:${Math.min(100, Math.round((1 - p.reloading / p.weapon.reloadTime) * 100))}%"></div></div><div class="reload-txt">Lädt nach…</div>`
      : `<div class="ammo-track"><div class="ammo-fill ${lowAmmo ? 'low' : ''}" style="width:${magRatio}%"></div></div>`;
    const gadget = p.unarmed ? this.gadget() : null;
    const gunName = gadget === 'coin' ? 'Münze' : gadget === 'jammer' ? 'Störsender' : p.unarmed ? 'Hände' : WEAPONS.find((w) => w.id === p.weapon.id)?.name ?? 'Pistole';
    this.set('slots', slotBar(s, gadget));
    if (gunName !== this.weaponShown) {
      this.weaponShown = gunName;
      this.weaponUntil = s.elapsed + 3;
    }
    const showName = this.full || s.elapsed < this.weaponUntil;
    const eye = pose ? { x: pose.x, y: 0, z: pose.z } : null;
    const civilianNear = !!eye && s.civilians.some((c) => c.alive && !c.gone && (c.state === 'idle' || c.state === 'toAlarm') && Math.abs(c.pos.y - pose!.y) < 2.4 && Math.hypot(c.pos.x - eye.x, c.pos.z - eye.z) < 6);
    // Störsender: nur zeigen, wenn er gerade etwas nützt oder läuft
    const jamLeft = Math.max(0, ...s.cameras.map((c) => c.jammedFor));
    const jammer = !s.hasJammer || s.status !== 'stealth' || !s.powerOn
      ? ''
      : jamLeft > 0
        ? `<span class="jam-on">Kameras blind <strong>${Math.ceil(jamLeft)} s</strong></span>`
        : s.jammerCooldown > 0
          ? this.full ? `<span>Störsender lädt <strong>${Math.ceil(s.jammerCooldown)} s</strong></span>` : ''
          : pose && s.camerasInJammerRange(pose).length > 0 ? '<span><kbd>H</kbd> Kameras stören</span>' : '';
    const reach = !!pose && s.guards.some((g) => g.conscious && g.state === 'alarmed' && s.status === 'stealth' && g.surrendered <= 0 && Math.abs(g.pos.y + 1 - pose.y) < 2 && Math.hypot(g.pos.x - pose.x, g.pos.z - pose.z) < 7);
    const tactical = (reach ? '<span class="jam-on"><kbd>Q</kbd> Hände hoch!</span>' : '') + jammer + (this.full
      ? `<span>Binder <strong>${s.zipties}</strong></span><span>Münzen <strong>${s.throwables}</strong></span><span>Geiseln <strong>${s.hostages()}</strong></span>`
      : civilianNear ? '<span><kbd>Q</kbd> Drohen</span>' : '');
    this.set(
      'weapon',
      `${showName ? `<div class="weapon-name">${esc(gunName)}</div>` : ''}${p.weapon.melee || p.unarmed ? '' : `<div class="ammo-row"><span class="ammo-now ${lowAmmo ? 'low' : ''}">${p.ammo}</span><span class="ammo-res">${p.reserve}</span></div>${reloading ? reloadHtml : ''}`}` +
        (tactical ? `<div class="tactical-row">${tactical}</div>` : ''),
    );

    // ── Probelauf-Hinweisbox unten Mitte (`session.currentHint`, A20) ───────
    if (this.tip || s.currentHint) {
      this.el.tutorialHint.classList.remove('hidden');
      this.set('tutorialHint', this.tip ? `<span class="th-tag">${esc(shownKey(this.tip.keys))}</span> ${esc(this.tip.text)}` : `<span class="th-tag">Hinweis</span> ${esc(s.currentHint!)}`);
    } else {
      this.el.tutorialHint.classList.add('hidden');
    }

    // ── Ereignis-Log ────────────────────────────────────────────────────────
    this.set(
      'log',
      (this.full ? s.log.slice(-6) : s.log.filter((l) => s.elapsed - l.t < 6).slice(-2))
        .map((l) => `<div>${this.full ? `<span class="t">${fmtTime(l.t)}</span>` : ''}${esc(l.text)}</div>`)
        .join(''),
    );

    if ((s.status === 'escaped' || s.status === 'failed') && this.el.debrief.classList.contains('hidden')) {
      this.showDebrief(s);
    }
  }

  private readVaultSettlement(): { payout: Payout | null; campaign: CampaignState | null } {
    const vault = (window as unknown as { __vault?: { payout?: Payout | null; campaign?: CampaignState } }).__vault;
    return {
      payout: vault?.payout ?? null,
      campaign: vault?.campaign ?? null,
    };
  }

  private renderPayoutSection(payout: Payout | null, campaign: CampaignState | null, playerCount = 1): string {
    if (!payout) {
      return `<div class="payout-box payout-pending">Abrechnung wird berechnet…</div>`;
    }
    const fmtCash = (n: number) => `${usd(n)}`;
    const totalSign = payout.total > 0 ? '+' : payout.total < 0 ? '−' : '';
    const totalCls = payout.total > 0 ? 'stat-good' : payout.total < 0 ? 'stat-bad' : '';
    const heatDelta = payout.heatAfter - payout.heatBefore;
    const heatCls = heatDelta > 0 ? 'stat-bad' : heatDelta < 0 ? 'stat-good' : '';
    const heatArrow =
      heatDelta > 0 ? ` (+${heatDelta})` : heatDelta < 0 ? ` (${heatDelta})` : ' (unverändert)';
    const balanceRow = campaign
      ? `<tr class="payout-balance"><td>Neuer Kontostand</td><td><strong>${fmtCash(campaign.balance)}</strong></td></tr>`
      : '';
    const challengeRows = (payout.newChallenges ?? [])
      .map(
        (c) =>
          `<tr class="payout-challenge"><td>Herausforderung: ${esc(c.label)}</td><td class="stat-good">+${fmtCash(c.bonus)}</td></tr>`,
      )
      .join('');
    const dailyRow =
      payout.dailyBonus > 0
        ? `<tr class="payout-challenge"><td>Tagesbonus (+15 %)</td><td class="stat-good">+${fmtCash(payout.dailyBonus)}</td></tr>`
        : '';
    const recordPills: string[] = [];
    if (payout.boardPlace) {
      recordPills.push(`<span class="record-badge board-place">PLATZ ${payout.boardPlace} IN DER BESTENLISTE</span>`);
    }
    if (payout.records?.time) recordPills.push('<span class="record-badge">NEUE BESTZEIT</span>');
    if (payout.records?.loot) recordPills.push('<span class="record-badge">NEUER BEUTE-REKORD</span>');
    const recordsHtml = recordPills.length > 0 ? `<div class="record-badges">${recordPills.join('')}</div>` : '';

    return `<div class="payout-box">
      <div class="payout-head">${playerCount > 1 ? `KOOP-ABRECHNUNG · DEIN ANTEIL (${Math.round(koopShare(playerCount) * 100)} %)` : 'KAMPAGNEN-ABRECHNUNG'}</div>
      ${recordsHtml}
      <table class="payout-table">
        <tr><td>${playerCount > 1 ? `Gesicherte Beute (Dein Anteil ${Math.round(koopShare(playerCount) * 100)} %)` : 'Gesicherte Beute'}</td><td>${fmtCash(payout.loot)}</td></tr>
        ${payout.fenceCut > 0 ? `<tr><td>Hehler behält</td><td class="stat-bad">−${fmtCash(payout.fenceCut)}</td></tr>` : ''}
        ${payout.repeatCut > 0 ? `<tr><td>Bank ist gewarnt (Mission wiederholt)</td><td class="stat-bad">−${fmtCash(payout.repeatCut)}</td></tr>` : ''}
        ${payout.ghostBonus > 0 ? `<tr><td>Ghost-Bonus (+10 %)</td><td class="stat-good">+${fmtCash(payout.ghostBonus)}</td></tr>` : ''}
        ${payout.civilianPenalty > 0 ? `<tr><td>Zivilisten-Abzug</td><td class="stat-bad">−${fmtCash(payout.civilianPenalty)}</td></tr>` : ''}
        ${dailyRow}
        ${challengeRows}
        <tr class="payout-total"><td>Auszahlung</td><td class="${totalCls}">${totalSign}${fmtCash(Math.abs(payout.total))}</td></tr>
        <tr><td>Fahndungsdruck (Heat)</td><td class="${heatCls}">${payout.heatBefore} → ${payout.heatAfter} / ${MAX_HEAT}${heatArrow}</td></tr>
        ${balanceRow}
      </table>
    </div>`;
  }

  /** Untertitel für Rufe und Funk. */
  private showLine(by: string, text: string): void {
    this.el.callLine.textContent = '';
    this.el.callLine.append(Object.assign(document.createElement('b'), { textContent: `${tr(by)}:` }), ` ${text}`);
    const subs = getUserSettings().subtitles;
    this.el.callLine.classList.toggle('big', subs === 'big');
    this.el.callLine.classList.toggle('hidden', subs === 'off');
  }

  private renderSpecial(kind: SpecialKind, pending: boolean): string {
    const r = (window as unknown as { __vault?: { specialResult?: SpecialResult | null } }).__vault?.specialResult;
    if (pending) return '';
    if (!r?.points) return `<div class="payout-box payout-pending"><b>${SPECIAL_LABEL[kind]}</b><br>Diesmal gibt es keine Punkte. Du kannst es beliebig oft versuchen.</div>`;
    return `<div class="payout-box payout-pending"><b>${SPECIAL_LABEL[kind]}: ${num(r.points)} Punkte</b><br>${r.place === 1 ? 'Dein bester Versuch' : r.place ? `Platz ${r.place} deiner Versuche` : 'Nicht unter deinen besten fünf'}${r.cash ? `<br>Belohnung: <b>${usd(r.cash)}</b>` : ''}</div>`;
  }

  /** Vorschlag für den nächsten Einsatz im Abschlussbild (setzt main.ts). */
  nextMission: () => { name: string; start?: () => void; hint?: string } | null = () => null;

  /** Stufenbalken im Abschlussbild: füllt sich, zählt Stufen hoch, nennt die nächste Prämie. */
  private showLevel(): void {
    const g = (window as unknown as { __vault?: { gain?: LevelGain | null } }).__vault?.gain;
    const slot = this.el.debrief.querySelector<HTMLElement>('[data-k="debriefLevel"]');
    if (!g || !slot) return;
    // Erst jetzt ist der Einsatz verbucht
    const special = (window as unknown as { __vault?: { special?: Special | null } }).__vault?.special;
    const pay = this.el.debrief.querySelector<HTMLElement>('[data-k="debriefPayout"]');
    if (special && pay) pay.innerHTML = this.renderSpecial(special.kind, false);
    const total = g.after - g.before;
    const feats = (window as unknown as { __vault?: { achievements?: Achievement[] } }).__vault?.achievements ?? [];
    const fresh = Array.from({ length: g.level - g.levelBefore }, (_, i) => unlocksAt(g.levelBefore + 1 + i)).flat();
    const frame = (xp: number) => {
      const l = levelOf(xp);
      const [a, b] = [xpAt(l), xpAt(l + 1)];
      slot.querySelector('.lv-name')!.textContent = `Stufe ${l}, ${titleOf(l)}`;
      slot.querySelector<HTMLElement>('.lv-fill')!.style.width = `${Math.min(100, ((xp - a) / (b - a)) * 100)}%`;
      slot.querySelector('.lv-next')!.textContent = `Noch ${Math.max(0, Math.ceil(b - xp))} Punkte bis Stufe ${l + 1}: ${[`${usd(levelReward(l + 1))}`, unlockNames(unlocksAt(l + 1))].filter(Boolean).join(', ')}`;
      slot.firstElementChild!.classList.toggle('up', l > g.levelBefore);
    };
    slot.innerHTML = `<div class="lv-box"><div class="lv-top"><b class="lv-name"></b><span>+${total} Punkte</span></div><div class="lv-track"><div class="lv-fill"></div></div>
      <div class="lv-next"></div>${feats.length ? `<p class="lv-feat">${feats.length === 1 ? `<b>Erfolg: ${esc(feats[0].name)}</b>${esc(feats[0].desc)}` : `Erfolge ${feats.map((a) => `<b>${esc(a.name)}</b>`).join('')}`}</p>` : ''}<p>${g.lines.map((l) => `${esc(l.label)} <b>+${l.xp}</b>`).join('&emsp;')}</p>${g.reward ? `<p class="lv-reward">Stufe ${g.level} erreicht: +${usd(g.reward)}${fresh.length ? `<br><small>Neu im Angebot: ${esc(unlockNames(fresh, 5))}</small>` : ''}</p>` : ''}</div>`;
    const t0 = performance.now();
    let shown = g.levelBefore;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0 - 300) / 1400);
      const xp = g.before + total * Math.max(0, 1 - (1 - k) ** 3);
      frame(xp);
      if (levelOf(xp) > shown) {
        shown = levelOf(xp);
        heistAudio.ui('ok');
      }
      if (k < 1 && slot.isConnected) requestAnimationFrame(tick);
    };
    frame(g.before);
    requestAnimationFrame(tick);
  }

  private showDebrief(s: HeistSession): void {
    const d = s.debrief();
    const stageLabel = STAGE_NAMES[d.policeStage] ?? `Stufe ${d.policeStage}`;
    const { payout, campaign } = this.readVaultSettlement();

    const failTitle = { targetEscaped: 'ZIEL Entkommen', timeUp: 'ZEIT ABGELAUFEN', alarm: 'AUFGEFLOGEN', arrested: 'FESTGENOMMEN' }[d.failReason ?? 'arrested'];
    const failBadge = 'EINSATZ GESCHEITERT';
    const special = (window as unknown as { __vault?: { special?: Special | null } }).__vault?.special;
    const lent = Boolean((window as unknown as { __vault?: { lent?: boolean } }).__vault?.lent);
    const routeLabel =
      d.escapeRoute && d.escapeRoute !== 'main'
        ? (s.mission.escapeRoutes?.find((r) => r.id === d.escapeRoute)?.label ?? d.escapeRoute)
        : 'Hauptfluchtweg';
    const isFinaleWin = Boolean(s.mission.finale && !d.failed);
    const finaleBanner = isFinaleWin
      ? `<div class="finale-box">
          <div class="finale-tag">KAMPAGNE ABGESCHLOSSEN · ABSPANN · MEISTERDIEB</div>
          <p>Du hast alle 10 Missionen bis zur Bundesreserve gemeistert!${
            campaign?.stats
              ? ` Einsätze: <strong>${campaign.stats.heists}</strong> · Gesamtbeute: <strong>${usd(campaign.stats.totalLoot)}</strong> · Ghost-Läufe: <strong>${campaign.stats.ghosts}</strong> · Maras Beute: <strong>${usd(campaign.stats.crewLoot)}</strong>.`
              : ''
          }</p>
        </div>`
      : '';

    const upNext = this.nextMission();
    const diffCfg = DIFFICULTIES[d.difficulty ?? 'normal'];
    const diffText =
      diffCfg.loot > 1
        ? `${diffCfg.label} (Beute ×${num(diffCfg.loot)})`
        : diffCfg.label;

    this.el.debrief.innerHTML = `<div class="card debrief-card ${d.failed ? 'failed' : ''} ${isFinaleWin ? 'finale-win' : ''}">
      <div class="badge ${d.failed ? 'badge-fail' : ''}">${isFinaleWin ? 'FINALE GEMEISTERT' : d.failed ? failBadge : 'EINSATZ ABGESCHLOSSEN'}</div>
      <div class="rank rank-${d.rank}">${d.rank}</div>
      <h1>${d.failed ? failTitle : isFinaleWin ? 'BUNDESRESERVE GEKNACKT' : 'DEBRIEFING'}</h1><h2>${esc(s.mission.name)} · ${esc(diffText)}</h2>
      ${finaleBanner}
      ${this.story && !d.failed ? `<p class="story-outro">${esc(this.story.outro)}</p>` : ''}
      ${upNext?.hint && !d.failed ? `<p class="story-outro"><b>Als Nächstes: ${esc(upNext.name)}.</b> ${esc(upNext.hint)}</p>` : ''}
      <div class="debrief-grid">
      <div>
      <table>
        <tr><td>Einsatzzeit</td><td>${fmtTime(d.timeSeconds)}</td></tr>
        <tr><td>Gesicherte Beute</td><td>${usd(d.loot)} von ${usd(d.maxLoot)}</td></tr>
        ${!d.failed && d.escapeRoute ? `<tr><td>Fluchtweg</td><td>${esc(routeLabel)}</td></tr>` : ''}
        <tr><td>Entdeckungen</td><td>${d.timesSpotted}×</td></tr>
        <tr><td>Überwältigungen / Pager</td><td>${d.takedowns} / ${d.pagersUsed} von ${s.maxPagers}</td></tr>
        ${d.kills ? `<tr><td>Ausgeschaltete Gegner</td><td>${d.kills}</td></tr>` : ''}
        ${d.hostages ? `<tr><td>Geiseln genommen</td><td>${d.hostages}</td></tr>` : ''}
        ${d.civiliansKilled ? `<tr><td>Zivilisten getötet</td><td class="stat-bad">${d.civiliansKilled}</td></tr>` : ''}
        <tr><td>Höchste Polizeistufe</td><td>Stufe ${d.policeStage} (${esc(stageLabel)})</td></tr>
        ${d.ghost && !d.failed ? '<tr><td>Ghost-Wertung</td><td>Ja (100 % unentdeckt)</td></tr>' : ''}
        ${
          s.operatives.length > 1
            ? `<tr><td>Koop-Crew (${s.operatives.length} Spieler)</td><td class="${(d.operativesLeftBehind ?? 0) > 0 ? 'stat-bad' : 'stat-good'}">${
                (d.operativesLeftBehind ?? 0) > 0
                  ? `${d.operativesLeftBehind} Mitspieler zurückgelassen`
                  : 'Alle gemeinsam entkommen'
              }</td></tr>`
            : ''
        }
        ${
          d.crewLeftBehind
            ? `<tr><td>Komplizin Mara</td><td class="stat-bad">Zurückgelassen (+1 Fahndungsdruck · fehlt im nächsten Einsatz)</td></tr>`
            : (d.crewLoot ?? 0) > 0 || (d.crewJams ?? 0) > 0 || s.crew
              ? `<tr><td>Komplizin Mara</td><td>${usd((d.crewLoot ?? 0))} gesichert · ${d.crewJams ?? 0} Kamera gestört</td></tr>`
              : ''
        }
      </table>
      <div data-k="debriefLevel"></div>
      </div>
      <div data-k="debriefPayout">${
        special
          ? this.renderSpecial(special.kind, true)
          : lent
          ? `<div class="payout-box payout-pending">Mit geliehener Ausrüstung bleibt dir ein Anteil von <b>${usd(lentShare(d.loot))}</b>. Rekorde zählen nicht.</div>`
          : s.mission.tutorial
          ? '<div class="payout-box payout-pending">Übungsmission abgeschlossen – kein Einfluss auf Kontostand oder Fahndungsdruck.</div>'
          : this.renderPayoutSection(payout, campaign, s.operatives.length)
      }</div>
      </div>
      <div class="actions">
        ${upNext?.start && !d.failed ? `<button type="button" class="btn primary" data-debrief="next">Weiter: ${esc(upNext.name)}</button>` : ''}
        ${
          isFinaleWin
            ? `<button type="button" class="btn primary" data-debrief="title">Zum Startbildschirm</button>
               <button type="button" class="btn secondary" data-debrief="hideout">Ins Hauptquartier</button>`
            : (d.failed && s.operatives.length === 1 ? '<button type="button" class="btn primary" data-debrief="restart">Nochmal versuchen</button>' : '') +
              `<button type="button" class="btn ${upNext?.start || d.failed ? 'secondary' : 'primary'}" data-debrief="hideout">Ins Hauptquartier</button>` +
              (d.failed && s.operatives.length === 1 ? '' : '<button type="button" class="btn secondary" data-debrief="restart">Mission neu starten</button>')
        }
      </div>
    </div>`;

    this.el.debrief.classList.remove('hidden');
    this.syncLockHint();
    this.el.debrief.querySelector('[data-debrief="next"]')?.addEventListener('click', () => upNext?.start?.());
    requestAnimationFrame(() => requestAnimationFrame(() => this.showLevel()));

    const syncPayout = () => {
      const slot = this.el.debrief.querySelector<HTMLElement>('[data-k="debriefPayout"]');
      if (!slot) return;
      const latest = this.readVaultSettlement();
      if (latest.payout) {
        slot.innerHTML = this.renderPayoutSection(latest.payout, latest.campaign, s.operatives.length);
      }
    };

    // main.ts ruft settle() unmittelbar nach hud.update() auf → im nächsten Microtask/Frame aktualisieren
    if (!payout) {
      queueMicrotask(() => {
        syncPayout();
        if (!this.readVaultSettlement().payout) {
          requestAnimationFrame(syncPayout);
        }
      });
    }

    this.el.debrief.querySelector<HTMLButtonElement>('[data-debrief="title"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      try {
        sessionStorage.removeItem(TITLE_ENTERED_KEY);
      } catch {
        // ignoriert
      }
      if (this.onReturnToHideout) {
        this.onReturnToHideout();
        return;
      }
      location.reload();
    });

    this.el.debrief.querySelector<HTMLButtonElement>('[data-debrief="hideout"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.onReturnToHideout) {
        this.onReturnToHideout();
        return;
      }
      location.reload();
    });

    this.el.debrief.querySelector<HTMLButtonElement>('[data-debrief="restart"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      void loader.leave(s.mission.name, () => location.reload());
    });

    try {
      releasePointer();
    } catch {
      // ignoriert im Testmodus ohne Pointer-Lock
    }
  }

  /** Der Fluchtwagen steht immer am selben Fleck. Nach einem Alarm muss er erst startklar gemacht werden. */
  private extractionInfo(missionId: string): { spot: string; what: string; where: string } {
    const where: Record<string, string> = {
      'm00-probelauf': 'im Nordhof', 'm01-lindenhof': 'im Hinterhof', 'm02-konvoi': 'am Tunnelausgang', 'm03-kronberg': 'in der Seitenstraße', 'm04-sektor4': 'am Steg', 'm05-vandenberg': 'an der Rampe',
      'm06-coldvault': 'am Tunnelausgang', 'm07-mirage': 'an der Laderampe', 'm08-belvedere': 'hinter der Werkstatt', 'm09-muenzamt': 'am Westtor', 'm10-reserve': 'in der Lieferzone', 's07-stadtbank': 'im Hof neben der Bank', 's08-depot': 'im Hof neben der Garage', 's09-hotel': 'am Lieferanteneingang',
    };
    const what = missionId === 'm04-sektor4' ? 'Schnellboot' : 'Fluchtwagen';
    return { spot: `${what} ${where[missionId] ?? 'vor dem Laden'}`, what, where: where[missionId] ?? 'vor dem Laden' };
  }

  /**
   * Schematischer Grundriss für das Einsatz-Briefing (dynamisch aus `mission.blocks`).
   * Zeichnet bewusst KEINEN Stromkasten, KEINE Bohrstelle und KEINEN Schlüsselkarten-Fundort ein!
   */
  private renderBriefingMap(mission: MissionDefinition): string {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const b of mission.blocks) {
      if (b.kind !== 'wall' && b.kind !== 'floor' && b.id !== 'getawayVan') continue;
      minX = Math.min(minX, b.pos.x - b.size.x / 2);
      maxX = Math.max(maxX, b.pos.x + b.size.x / 2);
      minZ = Math.min(minZ, b.pos.z - b.size.z / 2);
      maxZ = Math.max(maxZ, b.pos.z + b.size.z / 2);
    }
    if (!Number.isFinite(minX)) return '';

    const pad = 1.6;
    const vbW = maxX - minX + pad * 2;
    const vbH = maxZ - minZ + pad * 2;
    // Norden (+Z) zeigt nach oben im Grundriss → SVG-Y = maxZ - z + pad
    const toX = (x: number) => +(x - minX + pad).toFixed(2);
    const toY = (z: number) => +(maxZ - z + pad).toFixed(2);

    const floorRects: string[] = [];
    const wallRects: string[] = [];
    const doorRects: string[] = [];
    const vanRects: string[] = [];

    for (const b of mission.blocks) {
      const rx = toX(b.pos.x - b.size.x / 2);
      const ry = toY(b.pos.z + b.size.z / 2);
      const rw = +b.size.x.toFixed(2);
      const rh = +b.size.z.toFixed(2);
      if (b.kind === 'floor') {
        const cls = b.pos.z < -12 ? 'bm-yard' : 'bm-floor';
        floorRects.push(`<rect class="${cls}" x="${rx}" y="${ry}" width="${rw}" height="${rh}" rx="0.2" />`);
      } else if (b.kind === 'wall') {
        wallRects.push(`<rect class="bm-wall" x="${rx}" y="${ry}" width="${rw}" height="${rh}" />`);
      } else if (b.kind === 'door') {
        doorRects.push(`<rect class="bm-door" x="${rx}" y="${ry}" width="${Math.max(rw, 0.35)}" height="${Math.max(rh, 0.35)}" />`);
      } else if (b.kind === 'vaultDoor') {
        doorRects.push(`<rect class="bm-vault" x="${rx}" y="${ry}" width="${rw}" height="${Math.max(rh, 0.55)}" />`);
      } else if (b.id === 'getawayVan') {
        vanRects.push(`<rect class="bm-van" x="${rx}" y="${ry}" width="${rw}" height="${rh}" rx="0.35" />`);
      }
    }

    const startX = toX(mission.playerStart.x);
    const startY = toY(mission.playerStart.z);
    const exX = toX(mission.extraction.pos.x);
    const exY = toY(mission.extraction.pos.z);

    // Ungefähre Bereichs-Beschriftungen (ohne Geheimnisse/Fundorte)
    const labels =
      mission.id === 'm00-probelauf'
        ? [
            { x: 0, z: -27, text: '01 START' },
            { x: 0, z: -16, text: '02 SCHATTEN' },
            { x: 0, z: -5, text: '03 TAKEDOWN' },
            { x: 0, z: 6, text: '04/05 BEUTE' },
            { x: 0, z: 18, text: '06 MÜNZWURF' },
            { x: 0, z: 28.5, text: 'FLUCHT' },
          ]
        : mission.id === 'm01-lindenhof'
        ? [
            { x: -5, z: -5, text: 'SCHALTERHALLE' },
            { x: 10, z: -5, text: 'BÜRO' },
            { x: 0, z: 7.2, text: 'TRESOR' },
            { x: -10.5, z: 7.2, text: '(MASSIV)' },
            { x: 10.5, z: 7.2, text: 'SICHERHEIT' },
            { x: -13, z: -12.1, text: '↑' },
            { x: -8.6, z: -13.6, text: 'HINTERHOF' },
          ]
        : mission.id === 'm02-konvoi'
          ? [
              { x: 1.5, z: -55, text: 'EINFAHRT' },
              { x: 1.5, z: 0, text: 'TUNNEL' },
              { x: 1.5, z: 58, text: 'FLUCHT' },
            ]
          : mission.id === 'm03-kronberg'
            ? [
                { x: -6, z: -5, text: 'SCHAURAUM' },
                { x: -1, z: 8, text: 'AUKTION' },
                { x: -11, z: 8, text: 'LAGER' },
                { x: 10, z: 4, text: 'BÜRO' },
                { x: 10, z: -8, text: 'TECHNIK' },
                { x: 20, z: -9, text: 'HOF' },
              ]
            : mission.id === 'm04-sektor4'
              ? [
                  { x: -14, z: -16, text: 'WESTDEPOT' },
                  { x: 22, z: -17, text: 'ZOLLBÜRO' },
                  { x: 0, z: 0, text: 'CONTAINER' },
                  { x: -20, z: 18, text: 'GOLD' },
                  { x: -10, z: 22, text: 'KRAN' },
                  { x: 12, z: 30, text: 'BOOT' },
                ]
              : mission.id === 'm05-vandenberg'
                ? [
                    { x: -8, z: -9, text: 'BÜROFLÄCHE' },
                    { x: 12, z: -9, text: 'LAGER' },
                    { x: -13, z: 7, text: 'PROKURIST' },
                    { x: 0, z: 4, text: 'VORRAUM' },
                    { x: 0, z: 11, text: 'TRESOR' },
                    { x: 13, z: 7, text: 'ZENTRALE' },
                  ]
                : mission.id === 'm06-coldvault'
                  ? [
                      { x: -16, z: 0, text: 'EINGANG' },
                      { x: 0, z: 8, text: 'SERVER' },
                      { x: 0, z: 0, text: 'HAUPTGANG' },
                      { x: 0, z: -8, text: 'TRESOR' },
                      { x: 18, z: 6, text: 'LEITSTAND' },
                      { x: 18, z: -6, text: 'SICHERH.' },
                    ]
                  : mission.id === 'm07-mirage'
            ? [
                { x: -7, z: 2, text: 'SPIELSAAL' },
                { x: -16, z: -11, text: 'WC' },
                { x: 10, z: 0, text: 'PERS.' },
                { x: 16, z: 9, text: 'ZÄHLRAUM' },
                { x: 16, z: -2, text: 'BÜRO' },
                { x: 16, z: -11, text: 'SICHERH.' },
              ]
            : mission.id === 'm08-belvedere'
              ? [
                  { x: -13, z: 8, text: 'WERKSTATT' },
                  { x: -1, z: 6, text: 'SAAL A' },
                  { x: 12, z: 6, text: 'SAAL B' },
                  { x: 2, z: -6, text: 'FOYER' },
                  { x: -13, z: -4, text: 'KELLER' },
                  { x: 15, z: -8, text: 'SICHERH.' },
                ]
              : mission.id === 'm09-muenzamt'
                ? [
                    { x: -16, z: -4, text: 'UMKLEIDE' },
                    { x: -2, z: -4, text: 'PRÄGEHALLE' },
                    { x: -6, z: 10, text: 'PLATTENLAGER' },
                    { x: 14, z: -9, text: 'LEITSTAND' },
                    { x: 14, z: 5, text: 'TRESOR' },
                  ]
                : mission.id === 'm10-reserve'
                  ? [
                      { x: -16, z: -8, text: 'HALLE' },
                      { x: -16, z: 8, text: 'INSPEKTION' },
                      { x: -2, z: 11, text: 'SERVER' },
                      { x: -2, z: -11, text: 'TECHNIK' },
                      { x: 1, z: 0, text: 'GANG' },
                      { x: 17, z: 0, text: 'TRESOR 1-3' },
                      { x: 17, z: -11, text: 'ZENTRALE' },
                      { x: 17, z: 11, text: 'DACH' },
                    ]
                  : [];
    const labelSvg = labels
      .map((l) => `<text class="bm-label" x="${toX(l.x)}" y="${toY(l.z)}">${l.text}</text>`)
      .join('');
    const altRoutesSvg = (mission.escapeRoutes ?? [])
      .map((r) => `<circle class="bm-alt-route" cx="${toX(r.pos.x)}" cy="${toY(r.pos.z)}" r="${r.radius.toFixed(2)}" />`)
      .join('');

    return `<svg class="bm-svg" viewBox="0 0 ${vbW.toFixed(2)} ${vbH.toFixed(2)}" role="img" aria-label="Grundriss ${esc(mission.name)}">
      ${floorRects.join('')}
      ${wallRects.join('')}
      ${doorRects.join('')}
      ${vanRects.join('')}
      <circle class="bm-ex-ring" cx="${exX}" cy="${exY}" r="${mission.extraction.radius.toFixed(2)}" />
      ${altRoutesSvg}
      <circle class="bm-start" cx="${startX}" cy="${startY}" r="0.65" />
      ${labelSvg}
    </svg>`;
  }

  private canOpenWheel(): boolean {
    if (!this.hasCrew || this.crewDown || this.minigameActive) return false;
    return this.el.start.classList.contains('hidden') && this.el.debrief.classList.contains('hidden');
  }

  private openWheel(): void {
    this.wheelOpen = true;
    this.wheelCursorX = 0;
    this.wheelCursorY = 0;
    this.wheelSelectedCmd = null;
    this.renderWheel();
    this.el.crewWheel.classList.remove('hidden');
  }

  private closeWheel(): void {
    if (!this.wheelOpen) return;
    this.wheelOpen = false;
    this.wheelSelectedCmd = null;
    this.el.crewWheel.classList.add('hidden');
  }

  private updateWheelSelection(): void {
    const dist = Math.hypot(this.wheelCursorX, this.wheelCursorY);
    if (dist < 20) {
      this.wheelSelectedCmd = null;
    } else {
      let bestCmd: CrewCommand | null = null;
      let bestDot = -Infinity;
      for (const opt of CREW_WHEEL_OPTIONS) {
        const rad = (opt.angleDeg * Math.PI) / 180;
        const dot = Math.cos(rad) * this.wheelCursorX + Math.sin(rad) * this.wheelCursorY;
        if (dot > bestDot) {
          bestDot = dot;
          bestCmd = opt.cmd;
        }
      }
      this.wheelSelectedCmd = bestCmd;
    }
    this.renderWheel();
  }

  private renderWheel(): void {
    const radius = 128;
    const segs = CREW_WHEEL_OPTIONS.map((opt) => {
      const rad = (opt.angleDeg * Math.PI) / 180;
      const x = Math.round(Math.cos(rad) * radius);
      const y = Math.round(Math.sin(rad) * radius);
      const used = opt.cmd === 'jamCamera' && this.crewJamUsed;
      const active = this.wheelSelectedCmd === opt.cmd && !used;
      return `<button type="button" class="cw-seg ${active ? 'active' : ''} ${used ? 'disabled' : ''}" data-crew-cmd="${opt.cmd}" style="transform:translate(calc(-50% + ${x}px), calc(-50% + ${y}px))">
        <span class="cw-key">${opt.key}</span>
        <strong>${esc(opt.label)}</strong>
        <small>${used ? 'Verbraucht' : esc(opt.sub)}</small>
      </button>`;
    }).join('');
    const sel = CREW_WHEEL_OPTIONS.find((o) => o.cmd === this.wheelSelectedCmd);
    const centerText = sel
      ? sel.cmd === 'jamCamera' && this.crewJamUsed
        ? 'Bereits verbraucht'
        : sel.label
      : 'Maus / 1–5';
    this.el.crewWheel.innerHTML = `<div class="cw-ring"></div>${segs}<div class="cw-hub"><small>MARA</small><strong>${esc(centerText)}</strong></div>`;
  }

  private renderBriefingFacts(s: HeistSession): string {
    const f = briefingFacts(s.mission);
    const isTest = new URLSearchParams(location.search).has('test');
    let campaign = this.readVaultSettlement().campaign;
    if (!campaign) {
      try {
        campaign = deserialize(localStorage.getItem(CAMPAIGN_STORAGE_KEY));
      } catch {
        campaign = null;
      }
    }

    const statPills: string[] = [
      `<span class="bf-stat">Wachen: <strong>${f.guards}</strong>${f.lateGuards > 0 ? ` <small>(+${f.lateGuards} später)</small>` : ''}</span>`,
      `<span class="bf-stat">Kameras: <strong>${f.cameras}</strong></span>`,
    ];
    if (f.civilians > 0) statPills.push(`<span class="bf-stat">Zivilisten: <strong>${f.civilians}</strong></span>`);
    if (f.lasers > 0) statPills.push(`<span class="bf-stat">Laser: <strong>${f.lasers}</strong></span>`);
    if (f.sensors + f.sweepers > 0) {
      statPills.push(`<span class="bf-stat">Sensoren/Drohnen: <strong>${f.sensors + f.sweepers}</strong></span>`);
    }
    statPills.push(
      `<span class="bf-stat">Max. Beute: <strong>${usd(f.maxLoot)}</strong></span>`,
      `<span class="bf-stat">Ziele: <strong>${f.objectives}</strong>${f.optionalObjectives > 0 ? ` <small>(+${f.optionalObjectives} opt.)</small>` : ''}</span>`,
      `<span class="bf-stat">Polizei: <strong>${f.policeArrival !== null ? `${f.policeArrival} s` : 'Standard'}</strong></span>`,
    );

    const toolName = (id: string): string => {
      const shopItem = itemById(id as ItemId);
      return shopItem ? shopItem.name : ITEM_LABEL[id] ?? id;
    };
    const isOwned = (id: string): boolean => {
      if (isTest) return s.inventory.has(id);
      if (s.inventory.has(id)) return true;
      return campaign && itemById(id as ItemId) ? hasItem(campaign, id as ItemId) : false;
    };

    const toolsHtml =
      f.tools.length > 0
        ? f.tools
            .map((id) => {
              const owned = isOwned(id);
              return `<span class="bf-tag ${owned ? 'ok' : 'missing'}">${owned ? '[OK]' : '[FEHLT]'} ${esc(toolName(id))}${owned ? '' : ' (nicht im Besitz)'}</span>`;
            })
            .join('')
        : '<span class="bf-tag neutral">Keine besonderen Werkzeuge nötig</span>';

    const findHtml =
      f.findItems.length > 0
        ? f.findItems.map((id) => `<span class="bf-tag find">${esc(toolName(id))}</span>`).join('')
        : '';

    const featuresHtml =
      f.features.length > 0
        ? f.features.map((ft) => `<span class="bf-tag feature">${esc(FEATURE_TEXT[ft])}</span>`).join('')
        : '';

    const escapesHtml = f.escapes.map((e) => esc(e)).join(' · ');

    return `
      <div class="bf-stats">${statPills.join('')}</div>
      <div class="bf-row"><span class="bf-lbl">Werkzeuge:</span><div class="bf-tags">${toolsHtml}</div></div>
      ${findHtml ? `<div class="bf-row"><span class="bf-lbl">Vor Ort:</span><div class="bf-tags">${findHtml}</div></div>` : ''}
      ${featuresHtml ? `<div class="bf-row"><span class="bf-lbl">Besonderheiten:</span><div class="bf-tags">${featuresHtml}</div></div>` : ''}
      <div class="bf-row"><span class="bf-lbl">Fluchtwege:</span><span class="bf-escapes">${escapesHtml}</span></div>`;
  }

  private sendCrewCommand(cmd: CrewCommand): void {
    const vault = (window as unknown as { __vault?: { player?: { crewCommand(c: CrewCommand): void } } }).__vault;
    vault?.player?.crewCommand(cmd);
  }

  private set(key: string, html: string): void {
    if (this.lastKey[key] === html) return;
    this.lastKey[key] = html;
    this.el[key].innerHTML = showKeys(html);
  }
}
