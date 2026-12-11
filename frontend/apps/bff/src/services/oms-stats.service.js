const DELIVERY_STATES = ['HandedToCarrier', 'OutForDelivery'];
const DELIVERED_STATES = ['DeliveredCOD_Confirmed', 'COD_Remitted'];
const FAIL_STATES = ['DeliveryFailed_Absent', 'ReturnInTransit_Refused', 'LostInTransit', 'Returned'];

/**
 * The dashboard formula, from pre-aggregated figures. Shared by mock mode (counted
 * from mock orders) and real mode (counted by engine-a).
 * @param {Record<string, number>} counts  orders per UI OrderState
 */
function statsFromCounts({ counts, caLivres = 0, carriersEnLivraison, expirentBientot = 0, annulesAuto = 0 }) {
  const byStatus = (s) => counts[s] ?? 0;
  const byStatuses = (ss) => ss.reduce((n, s) => n + byStatus(s), 0);

  const confirmer = byStatus('AwaitingValidation');
  const confirmes = byStatus('Confirmed') + byStatus('AwaitingPickup');
  const enLivraison = byStatuses(DELIVERY_STATES);
  const livres = byStatuses(DELIVERED_STATES);
  const echecs = byStatuses(FAIL_STATES);
  const annules = byStatus('Cancelled');
  const retoursStock = byStatus('Returned');

  const recues = Object.values(counts).reduce((n, c) => n + c, 0);
  const funnel = {
    recues,
    confirmees: confirmes + enLivraison + livres,
    expediees: enLivraison + livres,
    livrees: livres,
    echecs,
  };

  return {
    confirmer,
    confirmes,
    enLivraison,
    livres,
    echecs,
    annules,

    expirentBientot,
    caLivres,
    carriersEnLivraison: carriersEnLivraison ?? { Yalidine: 0, Maystro: 0, autres: 0 },
    retoursStock,
    quarantaine: retoursStock,
    annulesAuto,
    annulesManuel: annules - annulesAuto,

    funnel,
    tauxConfirmation: recues > 0 ? (confirmes + enLivraison + livres) / recues : 0,
    tauxLivraison: livres + echecs > 0 ? livres / (livres + echecs) : 0,
    tauxEchec: recues > 0 ? echecs / recues : 0,
    tauxAnnulation: recues > 0 ? annules / recues : 0,
    lastUpdatedAt: new Date().toISOString(),
  };
}

/** Mock mode: aggregate the mock orders, then apply the shared formula. */
function computeStats(orders) {
  const counts = {};
  orders.forEach((o) => { counts[o.status] = (counts[o.status] ?? 0) + 1; });

  const expirentBientot = orders.filter((o) => {
    if (o.status !== 'AwaitingValidation' || !o.autoCancelAt) return false;
    const remaining = new Date(o.autoCancelAt).getTime() - Date.now();
    return remaining > 0 && remaining < 30 * 60 * 1000;
  }).length;

  const caLivres = orders
    .filter((o) => o.status === 'DeliveredCOD_Confirmed')
    .reduce((s, o) => s + (o.codAmount ?? o.totalTTC ?? 0), 0);

  const carriersEnLivraison = { Yalidine: 0, Maystro: 0, autres: 0 };
  orders
    .filter((o) => DELIVERY_STATES.includes(o.status))
    .forEach((o) => {
      if (o.carrier === 'Yalidine') carriersEnLivraison.Yalidine += 1;
      else if (o.carrier === 'Maystro') carriersEnLivraison.Maystro += 1;
      else carriersEnLivraison.autres += 1;
    });

  const annulesAuto = orders.filter(
    (o) => o.status === 'Cancelled' && o.cancelReason && o.cancelReason.toLowerCase().includes('expire'),
  ).length;

  return statsFromCounts({ counts, caLivres, carriersEnLivraison, expirentBientot, annulesAuto });
}

module.exports = { computeStats, statsFromCounts };
