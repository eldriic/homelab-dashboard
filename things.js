// Things 3 via Things Cloud (API non officielle, SDK @vanpana/things-ts-sdk, version figée).
// Lecture : une zone Things (config `thingsArea`, ex. « Perso ») ou, à défaut, la vue « Aujourd'hui ».
// Écriture : cocher, créer (rangée dans la zone).
// Le SDK valide chaque write (schéma 301 seulement, Task7, jamais une tâche récurrente) :
// on ne passe jamais ses options `unsafe`.
import {
  ThingsClient, allTasks, emptyState, syncState, exportState, importState, today, buildCreate, buildEdit,
  preflightFromState, recurrenceBlockedIds, WriteRefusedError, UnauthorizedError, CommitOutcomeUnknownError, ItemAction,
} from '@vanpana/things-ts-sdk';

const SYNC_TTL = 60_000;          // lecture : au plus une synchro par minute
const AUTH_BACKOFF = 3600_000;    // après un 401 : on se tait 1 h (pas de martelage du compte)

/** Date UTC minuit (convention Things) → 'AAAA-MM-JJ'. */
export const isoDay = d => (d ? d.toISOString().slice(0, 10) : null);

/** Projection d'une tâche du SDK vers le contrat de /api/todo. */
export function toItem(state, t, todayIso, blocked) {
  const parentId = t.parentTaskIds[0] ?? null;
  const areaId = t.areaIds[0] ?? (parentId ? state.tasks.get(parentId)?.fields.ar?.[0] : null) ?? null;
  const projet = parentId ? state.tasks.get(parentId)?.fields.tt ?? null : null;
  const zone = areaId ? state.areas.get(areaId)?.fields.tt ?? null : null;
  const echeance = isoDay(t.deadlineDate);
  return {
    id: t.uuid,
    titre: t.title,
    echeance,
    retard: echeance !== null && echeance < todayIso,
    liste: projet ?? zone,
    recurrente: blocked.has(t.uuid),
    fait: false,
  };
}

/** « ✏️Perso » → « perso » : on compare les zones sans emoji ni casse. */
export const normTitle = s => String(s ?? '').replace(/[^\p{L}\p{N} ]/gu, '').trim().toLowerCase();

export function findArea(state, name) {
  const want = normTitle(name);
  for (const [id, e] of state.areas) if (normTitle(e.fields.tt) === want) return id;
  return null;
}

/**
 * Tâches ouvertes d'une zone, directement ou via un de ses projets, dans l'ordre de Things (`ix`).
 * Exclus : « Un jour » (comme Things, qui les replie), modèles de récurrence, corbeille.
 */
export function areaTasks(state, areaId) {
  const projectArea = id => state.tasks.get(id)?.fields.ar?.[0];
  const areaOf = t => t.areaIds[0] ?? projectArea(t.parentTaskIds[0])
    ?? projectArea(state.tasks.get(t.actionGroupIds[0])?.fields.pr?.[0]) ?? null;
  return allTasks(state)
    .filter(t => t.type === 0 && t.status === 0 && !t.inTrash && state.tasks.get(t.uuid).fields.rr == null)
    .filter(t => !(t.schedule === 2 && t.scheduledDate === null))
    .filter(t => areaOf(t) === areaId)
    .sort((a, b) => a.index - b.index);
}

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function createThings({ email, password, file, area: areaName = null, timeZone = 'Europe/Paris', readJson, writeJson, log, fetch }) {
  const enabled = Boolean(email && password);
  // Le serveur décode l'en-tête « Password … » comme une URL : un « % » brut donne un 400.
  // Le SDK l'envoie tel quel (le client Python de référence l'encode) : on l'encode ici.
  const client = enabled ? new ThingsClient(email, encodeURIComponent(password), fetch ? { fetch } : {}) : null;
  let state = null;
  let history = null;
  let syncedAt = 0;
  let authBlockedUntil = 0;
  let lastError = null;
  let queue = Promise.resolve();

  // Toutes les opérations réseau passent l'une après l'autre (un seul curseur, un seul write à la fois).
  const serial = fn => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };

  async function load() {
    if (state) return;
    const snap = await readJson(file, null);
    state = (snap && importState(snap)) || emptyState();
  }

  async function sync() {
    if (Date.now() < authBlockedUntil) throw new HttpError(503, 'Things Cloud : identifiants refusés, nouvel essai plus tard');
    await load();
    try {
      history ??= await client.ownHistory();
      const before = state.cursor;
      await syncState(history, state);
      if (state.cursor !== before) await writeJson(file, exportState(state));
      syncedAt = Date.now();
      lastError = null;
    } catch (e) {
      if (e instanceof UnauthorizedError) {
        authBlockedUntil = Date.now() + AUTH_BACKOFF;
        history = null;
        log('things : 401, pause d’une heure');
      }
      lastError = e.message;
      throw e;
    }
  }

  async function list() {
    if (!enabled) return null;
    await serial(async () => {
      if (Date.now() - syncedAt < SYNC_TTL) return;
      try { await sync(); }
      catch (e) { if (!state || state.cursor === 0) throw e; log('things : synchro', e.message, '(on sert le cache)'); }
    });
    const now = new Date();
    const todayIso = new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);
    const blocked = recurrenceBlockedIds(state);
    const areaId = areaName ? findArea(state, areaName) : null;
    if (areaName && !areaId) lastError ??= `zone « ${areaName} » introuvable, vue Aujourd’hui affichée`;
    const tasks = areaId ? areaTasks(state, areaId) : today(state, { timeZone, now });
    return {
      source: 'things',
      vue: areaId ? areaName : 'Aujourd’hui',
      url: `things:///show?id=${areaId ?? 'today'}`,
      items: tasks.map(t => toItem(state, t, todayIso, blocked))
        .map(i => (areaId && i.liste === state.areas.get(areaId).fields.tt ? { ...i, liste: null } : i)),
      synchroLe: syncedAt ? new Date(syncedAt).toISOString() : null,
      erreur: lastError,
    };
  }

  // Un commit, à appeler DANS serial() : synchro, write validé par le SDK, resynchro.
  async function commitOne(make) {
    await sync(); // état et tête du serveur à jour : l'ancestor-index part de là
    let item;
    try { item = make(); }
    catch (e) { if (e instanceof WriteRefusedError) throw new HttpError(409, e.message); throw e; }
    try {
      await history.write([item], { preflight: targets => preflightFromState(state, targets) });
    } catch (e) {
      if (e instanceof WriteRefusedError) throw new HttpError(409, e.message);
      if (e instanceof CommitOutcomeUnknownError) {
        syncedAt = 0; // on ne renvoie surtout pas : la prochaine lecture dira si c'est passé
        throw new HttpError(502, 'Things Cloud : issue inconnue, vérifier dans Things');
      }
      if (e?.status === 409) { syncedAt = 0; throw new HttpError(409, 'Things a changé entre-temps, réessayer'); }
      if (e?.status >= 500) { syncedAt = 0; throw new HttpError(502, 'Things Cloud : issue inconnue, vérifier dans Things'); }
      throw e;
    }
    log('things :', item.action === ItemAction.Created ? 'création' : 'modification', item.uuid);
    syncedAt = 0;
    await sync().catch(e => log('things : resynchro', e.message));
    return item.uuid;
  }

  function write(make) {
    if (!enabled) return Promise.reject(new HttpError(404, 'Things non configuré'));
    return serial(async () => ({ id: await commitOne(make) }));
  }

  // Création : le SDK ne crée qu'en Inbox/N'importe quand/Aujourd'hui/Un jour, sans zone.
  // Pour la zone, 2ᵉ commit avec le builder `move` (qui vérifie que la zone existe).
  function create(titre) {
    if (!enabled) return Promise.reject(new HttpError(404, 'Things non configuré'));
    return serial(async () => {
      await sync();
      const areaId = areaName ? findArea(state, areaName) : null;
      const id = await commitOne(() => buildCreate({ title: titre, when: areaId ? 'anytime' : 'today' }, { timeZone }));
      if (areaId) {
        try { await commitOne(() => buildEdit(state, id, { move: { area: areaId } }, { timeZone })); }
        catch (e) { throw new HttpError(e.status ?? 502, `Tâche créée dans « N’importe quand », pas rangée dans ${areaName} : ${e.message}`); }
      }
      return { id };
    });
  }

  return {
    enabled,
    list,
    complete: id => write(() => buildEdit(state, id, { complete: true }, { timeZone })),
    // corbeille Things (récupérable), pas de suppression définitive
    trash: id => write(() => buildEdit(state, id, { trash: true }, { timeZone })),
    create,
  };
}
