import { createAuthRuntime } from '../modules/auth/auth.runtime.js';
import { messageModel } from '../modules/messages/message.model.js';
import { createMessageService } from '../modules/messages/message.service.js';
import { createSmtpNotifier } from '../modules/messages/notifier.js';
import { createBlog } from '../modules/blog/blog.js';
import { createAnalytics } from '../modules/analytics/analytics.js';
import { createResume } from '../modules/resume/resume.js';

export function createPrivatePersistence({ connection, config, logger, notifier, clock }) {
  const auth = createAuthRuntime({ connection, config, clock });
  const Message = messageModel(connection);
  const messages = createMessageService({ Message, config, logger, notifier: notifier ?? createSmtpNotifier(config), clock });
  const blog = createBlog(connection, clock);
  const analytics = createAnalytics(connection, Message, clock);
  const resume = createResume(connection);
  return { auth, Message, messages, blog, analytics, resume, async ensureIndexes() {
    await auth.Owner.createIndexes();
    await auth.Session.createIndexes();
    await Message.createIndexes();
    await blog.repository.ensureIndexes();
    await analytics.ensureIndexes();
  } };
}
