const env = require('../config/env');
const { engineRequest } = require('../lib/engineClient');
const notificationsMock = require('../mocks/notifications.mock');

// engine-a sends i18n keys (titleKey/bodyKey + params), not text. Until the web app
// translates those keys, the key itself is shown as the title and body.
const transformNotification = (n) => ({
  id: n.notificationId,
  type: n.eventType,
  module: n.module,
  titleFr: n.titleKey,
  titleAr: n.titleKey,
  bodyFr: n.bodyKey,
  bodyAr: n.bodyKey,
  params: n.params ?? {},
  referenceId: n.referenceId,
  read: n.read,
  createdAt: n.occurredAt,
});

/** The signed-in user's notifications: the engine takes the user from the token. */
const getNotifications = async () => {
  if (env.useMock) return { data: notificationsMock, meta: { total: notificationsMock.length } };
  const body = await engineRequest(`${env.engineAUrl}/v1/notifications?page=0&size=50`);
  const data = (body?.data ?? []).map(transformNotification);
  return { data, meta: { total: body?.pagination?.totalElements ?? data.length } };
};

module.exports = { getNotifications };
