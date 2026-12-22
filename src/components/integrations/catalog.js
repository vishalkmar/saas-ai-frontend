import {
  Code2,
  CreditCard,
  Database,
  Mail,
  MessageCircle,
  MessagesSquare,
  Phone,
  Send,
  ShoppingBag,
  Slack,
  Webhook,
} from 'lucide-react';

/**
 * Every tile in the Integrations hub, and what happens once each is connected.
 *
 * Only integrations this build can really connect get a tile you can open.
 * The rest are listed as "Coming soon" — shown, so a customer knows they are
 * planned, and never clickable, so nobody fills in a form that goes nowhere.
 *
 * `how` is the answer to "what does this do once it is connected?", written
 * for a business owner, not a developer. Keep it true: each line describes
 * something the platform does today.
 */
export const INTEGRATIONS = [
  {
    key: 'whatsapp',
    group: 'channels',
    name: 'WhatsApp Business',
    icon: MessageCircle,
    tone: 'bg-success-soft text-success',
    feature: 'whatsapp',
    description: 'Your agent answers customers on your WhatsApp number, day and night.',
    needs:
      'A WhatsApp Business account in Meta Business Manager: the phone number ID and a permanent access token.',
    how: [
      'A customer messages your WhatsApp number.',
      'If one of your published Bots matches, the bot runs first — menus, questions, API calls.',
      'Otherwise your AI agent answers from your Knowledge, in the customer’s language.',
      'Every conversation appears in the Inbox, where your team can read it and take over.',
      'WhatsApp allows free-form replies only within 24 hours of the customer’s last message; after that, a template is needed.',
    ],
  },
  {
    key: 'telegram',
    group: 'channels',
    name: 'Telegram',
    icon: Send,
    tone: 'bg-info-soft text-info',
    description: 'Your agent answers people who message your Telegram bot. Free, and set up in two minutes.',
    needs: 'A Telegram account. @BotFather gives you a bot token in a minute — free, no review.',
    how: [
      'You create a bot with @BotFather and paste its token here; we check it with Telegram.',
      'Someone messages your bot. If one of your published Bots is set to Telegram, it runs first — its buttons become Telegram buttons.',
      'Otherwise your AI agent answers from your Knowledge.',
      'Every chat appears in the Inbox, where your team can read it and take over. Group chats are ignored.',
    ],
  },
  {
    key: 'widget',
    group: 'channels',
    name: 'Website chat widget',
    icon: MessagesSquare,
    tone: 'bg-brand-50 text-link',
    description: 'A chat bubble on your website, answered by your agent.',
    needs: 'Access to your website’s HTML, to paste one line of script.',
    how: [
      'You choose the domains it may run on, its colour and greeting, then copy one line into your site.',
      'Visitors open the bubble and ask; your agent answers from your Knowledge and shows its sources.',
      'It only works on the domains you listed, so copying the snippet to another site does nothing.',
      'Conversations appear in the Inbox, and count towards your plan’s messages.',
    ],
  },
  {
    key: 'email',
    group: 'channels',
    name: 'Email inbox',
    icon: Mail,
    tone: 'bg-info-soft text-info',
    feature: 'email_channel',
    description: 'Your agent reads a support mailbox and drafts or sends replies.',
    needs:
      'The IMAP and SMTP details of a mailbox, such as support@yourcompany.com. Gmail and Outlook need an app password.',
    how: [
      'We check the mailbox every few minutes for new messages.',
      'Your agent writes a reply from your Knowledge, in the same thread.',
      'In review mode a person approves each draft before it goes; in auto mode it sends straight away.',
      'Automated mail, newsletters and loops are recognised and left alone.',
    ],
  },
  {
    key: 'api',
    group: 'channels',
    name: 'API & SDKs',
    icon: Code2,
    tone: 'bg-surface-sunken text-ink',
    feature: 'api_access',
    to: '/app/api-keys',
    description: 'Ask your agent from your own app, in any language.',
    needs: 'A developer, and an API key from the API Keys page.',
    how: [
      'Create a key on the API Keys page and choose what it may do.',
      'Your code sends a question to /v1/chat; the answer comes back with its sources.',
      'Official SDKs for Node.js, Python and PHP; samples for Java, Go, C#, Ruby and curl.',
    ],
  },
  {
    key: 'calling',
    group: 'channels',
    name: 'Phone calls',
    icon: Phone,
    tone: 'bg-success-soft text-success',
    to: '/app/calling',
    description: 'Your calling agent phones people, and answers when they call.',
    needs: 'A phone number: your own Twilio account, or one from us.',
    how: [
      'Create the agent in its own console: language, voice, script and training.',
      'Talk to it in your browser until you like what it says.',
      'Connect a number, add people, and it calls them in the hours you set.',
    ],
  },
  {
    key: 'database',
    group: 'data',
    name: 'Your database',
    icon: Database,
    tone: 'bg-warning-soft text-ink',
    feature: 'custom_database',
    description: 'Let your agent answer from live data — orders, stock, bookings.',
    needs: 'A read-only database user on PostgreSQL or MySQL, reachable from the internet.',
    how: [
      'You connect with a read-only user and choose which tables the agent may see.',
      'When a question needs live data, the agent writes a query on those tables only.',
      'Every query is checked: read-only, only the tables you shared, with a time and row limit.',
      'Each query is logged, and you can see and try them on this screen.',
    ],
  },
  {
    key: 'webhooks',
    group: 'data',
    name: 'Webhooks',
    icon: Webhook,
    tone: 'bg-danger-soft text-danger',
    description: 'Send events — a new conversation, a payment, a finished training — to your own system.',
    needs: 'An HTTPS endpoint on your server that answers 2xx. Owners and developers only.',
    how: [
      'You add your server’s URL and choose which events it should receive.',
      'When one happens, we POST it to your URL as JSON, signed with your secret.',
      'Your server checks the signature, then does what it needs — update a CRM, alert a team.',
      'A failed delivery is retried with back-off; an endpoint that keeps failing is paused.',
    ],
  },
];

export const COMING_SOON = [
  {
    key: 'shopify',
    name: 'Shopify',
    icon: ShoppingBag,
    description: 'Order updates and abandoned-cart reminders on WhatsApp.',
  },
  {
    key: 'razorpay',
    name: 'Razorpay',
    icon: CreditCard,
    description: 'Payment confirmations and failed-payment follow-ups.',
  },
  {
    key: 'slack',
    name: 'Slack',
    icon: Slack,
    description: 'Hand a conversation to your team in a Slack channel.',
  },
];

export const GROUPS = [
  { key: 'channels', title: 'Channels', description: 'Where your customers reach your agent.' },
  {
    key: 'data',
    title: 'Data & automation',
    description: 'What your agent can read, and where your events go.',
  },
];
