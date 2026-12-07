import { createAuthRuntime } from '../modules/auth/auth.runtime.js';
import { messageModel } from '../modules/messages/message.model.js';
import { createMessageService } from '../modules/messages/message.service.js';
import { createSmtpNotifier } from '../modules/messages/notifier.js';

export function createPrivatePersistence({ connection, config, logger, notifier, clock }) {
  const auth = createAuthRuntime({ connection, config, clock });
  const Message = messageModel(connection);
  const messages = createMessageService({ Message, config, logger, notifier: notifier ?? createSmtpNotifier(config), clock });
  return { auth, Message, messages, async ensureIndexes() {
    await auth.Owner.createIndexes();
    await auth.Session.createIndexes();
    await Message.createIndexes();
  } };
}
