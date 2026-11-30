// Форма «Ваше мнение» внизу главной (index.html, index-ru.html, index-en.html).
//
// Обращение уходит в центр iTpich: POST https://api.itpich.am/api/public/feedback (адрес — в data-api секции).
// Центр принимает запросы только с itpich.am (CORS), проверяет всё заново и хранит обращение в базе; в Telegram
// сотрудникам уходят номер, тема, оценка и текст — без имени, почты и телефона.
//
// Шаги: 1) тема — карточки; 2) поля темы (у отзыва — оценка 1–5); 3) контакты — необязательны, но если указан хоть
// один, нужно согласие на обработку. Ключи тем и полей и их пределы — как в центре
// (print-kiosk: packages/shared/src/webFeedback.ts); при изменении менять в обоих местах.
//
// Защита от ботов: скрытое поле `fax` (человек его не видит) и время с открытия страницы — центр отсеивает слишком
// быстрые отправки. Ключ обращения (submissionId) создаётся один раз и не меняется при повторе после ошибки — второй
// заявки не будет. Введённое не стирается, пока центр не подтвердил сохранение.
//
// Текст клиента попадает на страницу только через textContent — HTML из него не исполняется.
(function () {
  'use strict';

  var root = document.getElementById('feedback');
  if (!root) return;
  var API = root.getAttribute('data-api');
  var LANG = (document.documentElement.lang || 'hy').slice(0, 2);
  var openedAt = Date.now();
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Длина абзаца — как WEB_FEEDBACK_TEXT_MAX в центре (решение владельца 30.11.2026). */
  var TEXT_MAX = 500;

  /** Темы — в порядке карточек; поля — как в центре (WEB_FEEDBACK_FIELDS). */
  var TOPICS = [
    { key: 'review', icon: '⭐', rated: true, fields: [
      { key: 'liked', kind: 'text', required: false, max: TEXT_MAX },
      { key: 'improve', kind: 'text', required: false, max: TEXT_MAX }
    ] },
    { key: 'print_issue', icon: '🖨️', fields: [
      { key: 'location', kind: 'line', required: true, max: 200 },
      { key: 'problem', kind: 'text', required: true, max: TEXT_MAX },
      { key: 'happenedAt', kind: 'line', required: false, max: 100 },
      { key: 'orderId', kind: 'line', required: false, max: 60 }
    ] },
    { key: 'idea', icon: '💡', fields: [
      { key: 'idea', kind: 'text', required: true, max: TEXT_MAX },
      { key: 'solves', kind: 'text', required: false, max: TEXT_MAX }
    ] },
    { key: 'new_service', icon: '🆕', fields: [
      { key: 'service', kind: 'text', required: true, max: TEXT_MAX },
      { key: 'frequency', kind: 'choice', required: false, choices: ['daily', 'weekly', 'monthly', 'rarely'] }
    ] },
    { key: 'partnership', icon: '🤝', contactRequired: true, fields: [
      { key: 'organization', kind: 'line', required: true, max: 200 },
      { key: 'proposal', kind: 'text', required: true, max: TEXT_MAX }
    ] },
    { key: 'other', icon: '❓', fields: [
      { key: 'message', kind: 'text', required: true, max: TEXT_MAX }
    ] }
  ];

  var TEXTS = {
    ru: {
      steps: ['Тема', 'Подробности', 'Контакты'],
      pick: 'Выберите тему обращения',
      topics: {
        review: ['Отзыв о сервисе', 'Оцените и расскажите, как всё прошло'],
        print_issue: ['Проблема с печатью', 'Что-то пошло не так у киоска'],
        idea: ['Предложение или идея', 'Как сделать сервис лучше'],
        new_service: ['Новая услуга', 'Чего не хватает в киоске'],
        partnership: ['Сотрудничество', 'Для организаций и партнёров'],
        other: ['Другой вопрос', 'Всё остальное']
      },
      rating: 'Ваша оценка',
      stars: ['Плохо', 'Так себе', 'Нормально', 'Хорошо', 'Отлично'],
      fields: {
        liked: ['Что вам понравилось?'],
        improve: ['Что можно улучшить?'],
        location: ['Где находился киоск?', 'Адрес или название места'],
        problem: ['Опишите проблему', 'Что произошло и что было на экране'],
        happenedAt: ['Когда это произошло?', 'Например: вчера около 15:00'],
        orderId: ['Номер заказа', 'Если знаете'],
        idea: ['Опишите вашу идею'],
        solves: ['Какую проблему она решает?'],
        service: ['Какую услугу вы хотели бы видеть?'],
        frequency: ['Как часто вы бы ей пользовались?'],
        organization: ['Название организации'],
        proposal: ['Описание предложения'],
        message: ['Текст обращения']
      },
      frequency: { daily: 'Каждый день', weekly: 'Каждую неделю', monthly: 'Раз в месяц', rarely: 'Редко' },
      optional: 'необязательно',
      contactsTitle: 'Как с вами связаться?',
      contactsHint: 'Все поля необязательны. Оставьте контакты, если хотите получить ответ, — или отправьте анонимно.',
      contactsRequired: 'Укажите имя и почту или телефон — без них мы не сможем ответить.',
      name: 'Имя',
      email: 'Почта',
      phone: 'Телефон',
      phonePlaceholder: '+374 91 234 567',
      consent: 'Даю согласие на обработку моих контактных данных, чтобы iTpich ответил на это обращение. Подробнее — в ',
      consentLink: 'политике конфиденциальности',
      anonymous: 'Обращение анонимное — ответить мы не сможем.',
      next: 'Далее',
      back: 'Назад',
      send: 'Отправить',
      sending: 'Отправляем…',
      errors: {
        required: 'Заполните это поле',
        tooLong: 'Слишком длинный текст',
        email: 'Проверьте адрес почты',
        phone: 'Номер в международном формате: + и 8–15 цифр',
        nameInvalid: 'Только буквы, пробел, дефис и апостроф',
        nameShort: 'Слишком короткое имя',
        rating: 'Поставьте оценку',
        contact: 'Укажите почту или телефон',
        consent: 'Отметьте согласие, чтобы отправить контакты'
      },
      fail: {
        network: 'Не удалось отправить — проверьте интернет и попробуйте ещё раз. Всё, что вы написали, сохранено.',
        limit: 'Слишком много обращений. Попробуйте через несколько минут — всё, что вы написали, сохранено.',
        invalid: 'Проверьте поля формы и попробуйте ещё раз.',
        server: 'Сервис временно недоступен. Попробуйте позже — всё, что вы написали, сохранено.'
      },
      thanks: 'Спасибо за обратную связь! ❤️',
      thanksText: 'Каждое ваше сообщение помогает нам становиться лучше.',
      number: 'Номер обращения: ',
      top: 'Вернуться наверх'
    },
    en: {
      steps: ['Topic', 'Details', 'Contacts'],
      pick: 'Choose a topic',
      topics: {
        review: ['Service feedback', 'Rate us and tell us how it went'],
        print_issue: ['Printing problem', 'Something went wrong at the kiosk'],
        idea: ['Suggestion or idea', 'How to make the service better'],
        new_service: ['New service', 'What the kiosk is missing'],
        partnership: ['Partnership', 'For organisations and partners'],
        other: ['Other question', 'Anything else']
      },
      rating: 'Your rating',
      stars: ['Poor', 'Fair', 'OK', 'Good', 'Excellent'],
      fields: {
        liked: ['What did you like?'],
        improve: ['What could be improved?'],
        location: ['Where was the kiosk?', 'Address or place name'],
        problem: ['Describe the problem', 'What happened and what was on the screen'],
        happenedAt: ['When did it happen?', 'For example: yesterday around 3 pm'],
        orderId: ['Order number', 'If you know it'],
        idea: ['Describe your idea'],
        solves: ['What problem does it solve?'],
        service: ['What service would you like to see?'],
        frequency: ['How often would you use it?'],
        organization: ['Organisation name'],
        proposal: ['Describe your proposal'],
        message: ['Your message']
      },
      frequency: { daily: 'Every day', weekly: 'Every week', monthly: 'Once a month', rarely: 'Rarely' },
      optional: 'optional',
      contactsTitle: 'How can we reach you?',
      contactsHint: 'All fields are optional. Leave your contacts if you would like a reply — or send anonymously.',
      contactsRequired: 'Please give your name and an email or phone number — otherwise we cannot reply.',
      name: 'Name',
      email: 'Email',
      phone: 'Phone',
      phonePlaceholder: '+374 91 234 567',
      consent: 'I agree to the processing of my contact details so that iTpich can reply to this message. Details are in the ',
      consentLink: 'privacy policy',
      anonymous: 'You are sending anonymously — we will not be able to reply.',
      next: 'Next',
      back: 'Back',
      send: 'Send',
      sending: 'Sending…',
      errors: {
        required: 'Please fill in this field',
        tooLong: 'The text is too long',
        email: 'Check the email address',
        phone: 'International format: + and 8–15 digits',
        nameInvalid: 'Letters, spaces, hyphens and apostrophes only',
        nameShort: 'The name is too short',
        rating: 'Choose a rating',
        contact: 'Give an email or a phone number',
        consent: 'Tick the consent box to send your contacts'
      },
      fail: {
        network: 'Could not send — check your internet connection and try again. Everything you wrote is saved.',
        limit: 'Too many messages. Try again in a few minutes — everything you wrote is saved.',
        invalid: 'Please check the form fields and try again.',
        server: 'The service is temporarily unavailable. Try again later — everything you wrote is saved.'
      },
      thanks: 'Thank you for your feedback! ❤️',
      thanksText: 'Every message helps us get better.',
      number: 'Reference number: ',
      top: 'Back to top'
    },
    hy: {
      steps: ['Թեմա', 'Մանրամասներ', 'Կոնտակտներ'],
      pick: 'Ընտրեք դիմումի թեման',
      topics: {
        review: ['Կարծիք ծառայության մասին', 'Գնահատեք և պատմեք, թե ինչպես անցավ'],
        print_issue: ['Տպման խնդիր', 'Կրպակում ինչ-որ բան այնպես չգնաց'],
        idea: ['Առաջարկ կամ գաղափար', 'Ինչպես դարձնել ծառայությունն ավելի լավը'],
        new_service: ['Նոր ծառայություն', 'Ինչ է պակասում կրպակում'],
        partnership: ['Համագործակցություն', 'Կազմակերպությունների և գործընկերների համար'],
        other: ['Այլ հարց', 'Մնացած ամեն ինչ']
      },
      rating: 'Ձեր գնահատականը',
      stars: ['Վատ', 'Միջին', 'Նորմալ', 'Լավ', 'Գերազանց'],
      fields: {
        liked: ['Ի՞նչը ձեզ դուր եկավ'],
        improve: ['Ի՞նչը կարելի է բարելավել'],
        location: ['Որտե՞ղ էր կրպակը', 'Հասցե կամ վայրի անվանում'],
        problem: ['Նկարագրեք խնդիրը', 'Ինչ պատահեց և ինչ կար էկրանին'],
        happenedAt: ['Ե՞րբ դա տեղի ունեցավ', 'Օրինակ՝ երեկ, մոտ 15:00-ին'],
        orderId: ['Պատվերի համարը', 'Եթե գիտեք'],
        idea: ['Նկարագրեք ձեր գաղափարը'],
        solves: ['Ի՞նչ խնդիր է այն լուծում'],
        service: ['Ի՞նչ ծառայություն կցանկանայիք տեսնել'],
        frequency: ['Որքա՞ն հաճախ կօգտվեիք դրանից'],
        organization: ['Կազմակերպության անվանումը'],
        proposal: ['Առաջարկի նկարագրությունը'],
        message: ['Դիմումի տեքստը']
      },
      frequency: { daily: 'Ամեն օր', weekly: 'Ամեն շաբաթ', monthly: 'Ամիսը մեկ անգամ', rarely: 'Հազվադեպ' },
      optional: 'ըստ ցանկության',
      contactsTitle: 'Ինչպե՞ս կապվել ձեզ հետ',
      contactsHint: 'Բոլոր դաշտերը պարտադիր չեն։ Թողեք կոնտակտներ, եթե ցանկանում եք պատասխան ստանալ, կամ ուղարկեք անանուն։',
      contactsRequired: 'Նշեք անունը և էլ. փոստը կամ հեռախոսը․ առանց դրանց մենք չենք կարողանա պատասխանել։',
      name: 'Անուն',
      email: 'Էլ. փոստ',
      phone: 'Հեռախոս',
      phonePlaceholder: '+374 91 234 567',
      consent: 'Համաձայն եմ, որ իմ կոնտակտային տվյալները մշակվեն, որպեսզի iՏՊԻՉ-ը պատասխանի այս դիմումին։ Մանրամասները՝ ',
      consentLink: 'գաղտնիության քաղաքականությունում',
      anonymous: 'Դիմումն անանուն է․ մենք չենք կարողանա պատասխանել։',
      next: 'Հաջորդը',
      back: 'Հետ',
      send: 'Ուղարկել',
      sending: 'Ուղարկում ենք…',
      errors: {
        required: 'Լրացրեք այս դաշտը',
        tooLong: 'Տեքստը չափազանց երկար է',
        email: 'Ստուգեք էլ. փոստի հասցեն',
        phone: 'Միջազգային ձևաչափով՝ + և 8–15 թվանշան',
        nameInvalid: 'Միայն տառեր, բացատ, գծիկ և ապաթարց',
        nameShort: 'Անունը չափազանց կարճ է',
        rating: 'Ընտրեք գնահատականը',
        contact: 'Նշեք էլ. փոստը կամ հեռախոսը',
        consent: 'Նշեք համաձայնությունը՝ կոնտակտներն ուղարկելու համար'
      },
      fail: {
        network: 'Չհաջողվեց ուղարկել․ ստուգեք ինտերնետը և նորից փորձեք։ Ձեր գրածը պահպանված է։',
        limit: 'Չափազանց շատ դիմումներ։ Փորձեք մի քանի րոպեից․ ձեր գրածը պահպանված է։',
        invalid: 'Ստուգեք ձևի դաշտերը և նորից փորձեք։',
        server: 'Ծառայությունը ժամանակավորապես անհասանելի է։ Փորձեք ավելի ուշ․ ձեր գրածը պահպանված է։'
      },
      thanks: 'Շնորհակալություն արձագանքի համար ❤️',
      thanksText: 'Ձեր յուրաքանչյուր հաղորդագրություն օգնում է մեզ դառնալ ավելի լավը։',
      number: 'Դիմումի համարը՝ ',
      top: 'Վերադառնալ վերև'
    }
  };
  var T = TEXTS[LANG] || TEXTS.hy;
  var PRIVACY = { hy: 'privacy-hy.html', ru: 'privacy-ru.html', en: 'privacy.html' }[LANG] || 'privacy-hy.html';

  // Те же правила, что у центра (feedback.ts, webFeedback.ts).
  var NAME_PATTERN = /^[\p{L}][\p{L} .'’-]*$/u;
  var EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var PHONE_PATTERN = /^\+\d{8,15}$/;

  var state = {
    submissionId: newId(),
    topic: null,
    rating: null,
    details: {},
    step: 1,
    sending: false
  };

  // ── Разметка ────────────────────────────────────────────────────────────────

  /** Элемент с классом и текстом (текст — только textContent). */
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function newId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  function topicOf(key) {
    for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i].key === key) return TOPICS[i];
    return null;
  }

  var form = el('form', 'fb-form');
  form.noValidate = true;
  form.setAttribute('aria-describedby', 'fb-status');

  // Шаги сверху: где клиент и сколько осталось.
  var stepsBar = el('ol', 'fb-steps');
  T.steps.forEach(function (label, i) {
    var li = el('li', null);
    li.appendChild(el('span', 'fb-step-num', String(i + 1)));
    li.appendChild(el('span', 'fb-step-label', label));
    stepsBar.appendChild(li);
  });

  // Ловушка для ботов: вне экрана, без фокуса, для читалок скрыта.
  var trap = el('div', 'fb-trap');
  trap.setAttribute('aria-hidden', 'true');
  var trapInput = el('input');
  trapInput.type = 'text';
  trapInput.name = 'fax';
  trapInput.tabIndex = -1;
  trapInput.autocomplete = 'off';
  trap.appendChild(trapInput);

  var panes = [el('div', 'fb-pane'), el('div', 'fb-pane'), el('div', 'fb-pane')];
  var status = el('p', 'fb-status');
  status.id = 'fb-status';
  status.setAttribute('role', 'alert');

  form.appendChild(stepsBar);
  form.appendChild(trap);
  panes.forEach(function (pane) { form.appendChild(pane); });
  form.appendChild(status);

  var success = el('div', 'fb-success');
  success.hidden = true;
  success.tabIndex = -1;

  // ── Шаг 1: тема ─────────────────────────────────────────────────────────────

  var pickTitle = el('h3', 'fb-pane-title', T.pick);
  pickTitle.id = 'fb-pick';
  pickTitle.tabIndex = -1;
  panes[0].appendChild(pickTitle);
  var cards = el('div', 'fb-topics');
  cards.setAttribute('role', 'radiogroup');
  cards.setAttribute('aria-labelledby', 'fb-pick');
  TOPICS.forEach(function (topic) {
    var card = el('button', 'fb-topic');
    card.type = 'button';
    card.setAttribute('role', 'radio');
    card.setAttribute('aria-checked', 'false');
    card.setAttribute('data-topic', topic.key);
    card.appendChild(el('span', 'fb-topic-icon', topic.icon)).setAttribute('aria-hidden', 'true');
    card.appendChild(el('span', 'fb-topic-title', T.topics[topic.key][0]));
    card.appendChild(el('span', 'fb-topic-hint', T.topics[topic.key][1]));
    card.addEventListener('click', function () {
      state.topic = topic.key;
      Array.prototype.forEach.call(cards.children, function (c) {
        c.setAttribute('aria-checked', String(c === card));
      });
      buildDetails();
      go(2);
    });
    cards.appendChild(card);
  });
  panes[0].appendChild(cards);

  // ── Шаг 2: подробности (строится под тему) ──────────────────────────────────

  var detailsBox = el('div', 'fb-fields');
  panes[1].appendChild(detailsBox);
  panes[1].appendChild(navRow(1, 3, T.next));

  /** Поле с подписью, подсказкой и местом для ошибки. */
  function fieldWrap(id, label, optional) {
    var wrap = el('div', 'fb-field');
    var lab = el('label', 'fb-label', label);
    lab.htmlFor = id;
    if (optional) lab.appendChild(el('span', 'fb-optional', ' · ' + T.optional));
    wrap.appendChild(lab);
    return wrap;
  }

  function errorSlot(id) {
    var slot = el('p', 'fb-error');
    slot.id = id + '-error';
    return slot;
  }

  function buildDetails() {
    var topic = topicOf(state.topic);
    detailsBox.textContent = '';
    var title = el('h3', 'fb-pane-title', T.topics[topic.key][0]);
    title.tabIndex = -1;
    detailsBox.appendChild(title);

    if (topic.rated) {
      var group = el('fieldset', 'fb-field fb-rating');
      group.appendChild(el('legend', 'fb-label', T.rating));
      var stars = el('div', 'fb-stars');
      for (var n = 1; n <= 5; n++) {
        var star = el('label', 'fb-star');
        var input = el('input');
        input.type = 'radio';
        input.name = 'rating';
        input.value = String(n);
        input.checked = state.rating === n;
        input.setAttribute('aria-label', n + ' — ' + T.stars[n - 1]);
        input.addEventListener('change', onRating);
        star.appendChild(input);
        star.appendChild(el('span', 'fb-star-shape', '★')).setAttribute('aria-hidden', 'true');
        stars.appendChild(star);
      }
      group.appendChild(stars);
      var caption = el('span', 'fb-star-caption', state.rating ? T.stars[state.rating - 1] : '');
      caption.setAttribute('aria-hidden', 'true');
      group.appendChild(caption);
      group.appendChild(errorSlot('fb-rating'));
      detailsBox.appendChild(group);
      paintStars();
    }

    topic.fields.forEach(function (field) {
      var id = 'fb-' + field.key;
      var texts = T.fields[field.key];
      if (field.kind === 'choice') {
        var set = el('fieldset', 'fb-field');
        set.appendChild(el('legend', 'fb-label', texts[0])).appendChild(el('span', 'fb-optional', ' · ' + T.optional));
        var chips = el('div', 'fb-chips');
        field.choices.forEach(function (choice) {
          var chip = el('label', 'fb-chip');
          var radio = el('input');
          radio.type = 'radio';
          radio.name = field.key;
          radio.value = choice;
          radio.checked = state.details[field.key] === choice;
          radio.addEventListener('change', function () { state.details[field.key] = choice; });
          chip.appendChild(radio);
          chip.appendChild(el('span', null, T.frequency[choice]));
          chips.appendChild(chip);
        });
        set.appendChild(chips);
        detailsBox.appendChild(set);
        return;
      }
      var wrap = fieldWrap(id, texts[0], !field.required);
      var control = el(field.kind === 'text' ? 'textarea' : 'input', 'fb-input');
      if (field.kind === 'text') control.rows = 4;
      else control.type = 'text';
      control.id = id;
      control.name = field.key;
      control.maxLength = field.max;
      control.required = field.required;
      if (texts[1]) control.placeholder = texts[1];
      control.value = state.details[field.key] || '';
      control.setAttribute('aria-describedby', id + '-error');
      // У абзаца — счётчик «N / 500»: видно, сколько осталось и почему ввод остановился (maxlength).
      var counter = null;
      if (field.kind === 'text') {
        counter = el('span', 'fb-counter');
        counter.id = id + '-count';
        control.setAttribute('aria-describedby', id + '-error ' + counter.id);
      }
      var count = function () {
        if (!counter) return;
        counter.textContent = control.value.length + ' / ' + field.max;
        counter.classList.toggle('full', control.value.length >= field.max);
      };
      control.addEventListener('input', function () {
        state.details[field.key] = control.value;
        clearError(control);
        count();
      });
      wrap.appendChild(control);
      if (counter) wrap.appendChild(counter);
      count();
      wrap.appendChild(errorSlot(id));
      detailsBox.appendChild(wrap);
    });
    updateContactsHint();
  }

  function onRating(event) {
    state.rating = Number(event.target.value);
    detailsBox.querySelector('.fb-star-caption').textContent = T.stars[state.rating - 1];
    showError(detailsBox.querySelector('.fb-rating'), 'fb-rating-error', '');
    paintStars();
  }

  /** Звёзды до выбранной — закрашены (и при наведении — до звезды под курсором, через CSS). */
  function paintStars() {
    Array.prototype.forEach.call(detailsBox.querySelectorAll('.fb-star'), function (star, i) {
      star.classList.toggle('on', state.rating !== null && i < state.rating);
    });
  }

  // ── Шаг 3: контакты ─────────────────────────────────────────────────────────

  var contactsTitle = el('h3', 'fb-pane-title', T.contactsTitle);
  contactsTitle.tabIndex = -1;
  panes[2].appendChild(contactsTitle);
  var contactsHint = el('p', 'fb-hint');
  panes[2].appendChild(contactsHint);

  var contactsGrid = el('div', 'fb-contacts');
  var contacts = {};
  [
    { key: 'fullName', label: T.name, type: 'text', autocomplete: 'name', max: 100 },
    { key: 'email', label: T.email, type: 'email', autocomplete: 'email', max: 120 },
    { key: 'phone', label: T.phone, type: 'tel', autocomplete: 'tel', max: 30, placeholder: T.phonePlaceholder }
  ].forEach(function (spec) {
    var id = 'fb-' + spec.key;
    var wrap = fieldWrap(id, spec.label, true);
    var input = el('input', 'fb-input');
    input.type = spec.type;
    input.id = id;
    input.name = spec.key;
    input.autocomplete = spec.autocomplete;
    input.maxLength = spec.max;
    if (spec.placeholder) input.placeholder = spec.placeholder;
    input.setAttribute('aria-describedby', id + '-error');
    input.addEventListener('input', function () {
      clearError(input);
      showError(contactsGrid, 'fb-contact-error', '');
      updateConsent();
    });
    contacts[spec.key] = input;
    wrap.appendChild(input);
    wrap.appendChild(errorSlot(id));
    contactsGrid.appendChild(wrap);
  });
  panes[2].appendChild(contactsGrid);
  var contactError = errorSlot('fb-contact');
  panes[2].appendChild(contactError);

  // Согласие появляется, когда введён хоть один контакт; без контактов — пометка об анонимности.
  var consentBox = el('div', 'fb-consent');
  var consentLabel = el('label', 'fb-check');
  var consent = el('input');
  consent.type = 'checkbox';
  consent.id = 'fb-consent';
  consent.setAttribute('aria-describedby', 'fb-consent-error');
  consent.addEventListener('change', function () { clearError(consent); });
  var consentText = el('span', null, T.consent);
  var link = el('a', null, T.consentLink);
  link.href = PRIVACY;
  link.target = '_blank';
  link.rel = 'noopener';
  consentText.appendChild(link);
  consentText.appendChild(document.createTextNode(LANG === 'hy' ? '։' : '.'));
  consentLabel.appendChild(consent);
  consentLabel.appendChild(consentText);
  consentBox.appendChild(consentLabel);
  consentBox.appendChild(errorSlot('fb-consent'));
  panes[2].appendChild(consentBox);
  var anonymousNote = el('p', 'fb-anon', T.anonymous);
  panes[2].appendChild(anonymousNote);

  var sendRow = navRow(2, null, T.send);
  var sendButton = sendRow.querySelector('.fb-primary');
  sendButton.type = 'submit';
  panes[2].appendChild(sendRow);

  function hasContacts() {
    return Boolean(contacts.fullName.value.trim() || contacts.email.value.trim() || contacts.phone.value.trim());
  }

  function updateConsent() {
    var show = hasContacts();
    consentBox.classList.toggle('open', show);
    consentBox.setAttribute('aria-hidden', String(!show));
    consent.tabIndex = show ? 0 : -1;
    link.tabIndex = show ? 0 : -1;
    anonymousNote.hidden = show || contactRequired();
  }

  function contactRequired() {
    var topic = topicOf(state.topic);
    return Boolean(topic && topic.contactRequired);
  }

  function updateContactsHint() {
    contactsHint.textContent = contactRequired() ? T.contactsRequired : T.contactsHint;
    contacts.fullName.parentNode.querySelector('.fb-optional').hidden = contactRequired();
    updateConsent();
  }

  // ── Навигация ───────────────────────────────────────────────────────────────

  /** Кнопки «Назад» и основная («Далее» / «Отправить»). */
  function navRow(back, next, label) {
    var row = el('div', 'fb-nav');
    var backButton = el('button', 'fb-secondary', T.back);
    backButton.type = 'button';
    backButton.addEventListener('click', function () { go(back); });
    var main = el('button', 'fb-primary', label);
    main.type = 'button';
    if (next) main.addEventListener('click', function () { if (validateDetails()) go(next); });
    row.appendChild(backButton);
    row.appendChild(main);
    return row;
  }

  /**
   * Показывает шаг. `quiet` — без фокуса и прокрутки (первый показ при загрузке страницы: форма внизу, страницу к
   * ней не тянем).
   */
  function go(step, quiet) {
    state.step = step;
    status.textContent = '';
    panes.forEach(function (pane, i) {
      var active = i + 1 === step;
      pane.hidden = !active;
      pane.classList.toggle('fb-enter', active && !reduceMotion);
    });
    Array.prototype.forEach.call(stepsBar.children, function (li, i) {
      li.classList.toggle('done', i + 1 < step);
      li.classList.toggle('current', i + 1 === step);
      if (i + 1 === step) li.setAttribute('aria-current', 'step');
      else li.removeAttribute('aria-current');
    });
    if (quiet) return;
    var heading = panes[step - 1].querySelector('.fb-pane-title');
    if (heading) heading.focus({ preventScroll: true });
    // Начало формы — в видимой части экрана (на телефоне шаг длиннее экрана).
    var top = form.getBoundingClientRect().top;
    if (top < 0) form.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }

  // ── Проверка ────────────────────────────────────────────────────────────────

  function showError(container, id, message) {
    var slot = container.querySelector('#' + id) || document.getElementById(id);
    if (slot) slot.textContent = message;
  }

  function setError(control, message) {
    control.setAttribute('aria-invalid', 'true');
    document.getElementById(control.id + '-error').textContent = message;
  }

  function clearError(control) {
    control.removeAttribute('aria-invalid');
    var slot = document.getElementById(control.id + '-error');
    if (slot) slot.textContent = '';
  }

  function validateDetails() {
    var topic = topicOf(state.topic);
    var first = null;
    if (topic.rated && state.rating === null) {
      showError(detailsBox, 'fb-rating-error', T.errors.rating);
      first = first || detailsBox.querySelector('input[name="rating"]');
    }
    topic.fields.forEach(function (field) {
      if (field.kind === 'choice') return;
      var control = document.getElementById('fb-' + field.key);
      var value = control.value.trim();
      if (field.required && !value) {
        setError(control, T.errors.required);
        first = first || control;
      } else if (value.length > field.max) {
        setError(control, T.errors.tooLong);
        first = first || control;
      }
    });
    if (first) first.focus();
    return !first;
  }

  function validateContacts() {
    var first = null;
    var name = contacts.fullName.value.trim().replace(/\s+/g, ' ');
    var email = contacts.email.value.trim();
    var phone = contacts.phone.value.replace(/[\s().-]/g, '');
    if (name && name.length < 2) setError(contacts.fullName, T.errors.nameShort);
    else if (name && !NAME_PATTERN.test(name)) setError(contacts.fullName, T.errors.nameInvalid);
    else if (!name && contactRequired()) setError(contacts.fullName, T.errors.required);
    if (contacts.fullName.getAttribute('aria-invalid')) first = contacts.fullName;
    if (email && !EMAIL_PATTERN.test(email)) {
      setError(contacts.email, T.errors.email);
      first = first || contacts.email;
    }
    if (phone && !PHONE_PATTERN.test(phone)) {
      setError(contacts.phone, T.errors.phone);
      first = first || contacts.phone;
    }
    if (contactRequired() && !email && !phone) {
      contactError.textContent = T.errors.contact;
      first = first || contacts.email;
    }
    if (hasContacts() && !consent.checked) {
      setError(consent, T.errors.consent);
      first = first || consent;
    }
    if (first) first.focus();
    return !first;
  }

  // ── Отправка ────────────────────────────────────────────────────────────────

  function payload() {
    var topic = topicOf(state.topic);
    var details = {};
    topic.fields.forEach(function (field) {
      var value = (state.details[field.key] || '').trim();
      if (value) details[field.key] = value;
    });
    var text = function (input) { return input.value.trim() || null; };
    return {
      submissionId: state.submissionId,
      topic: topic.key,
      rating: topic.rated ? state.rating : null,
      details: details,
      fullName: text(contacts.fullName),
      email: text(contacts.email),
      phone: text(contacts.phone),
      consent: hasContacts() && consent.checked,
      language: TEXTS[LANG] ? LANG : 'hy',
      fax: trapInput.value,
      elapsedMs: Date.now() - openedAt
    };
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (state.sending || state.step !== 3 || !validateContacts()) return;
    state.sending = true;
    sendButton.disabled = true;
    sendButton.textContent = T.sending;
    form.setAttribute('aria-busy', 'true');
    status.textContent = '';

    fetch(API, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload()),
      credentials: 'omit',
      cache: 'no-store'
    })
      .then(function (response) {
        if (response.ok) return response.json().then(done);
        status.textContent =
          response.status === 429 ? T.fail.limit : response.status === 400 ? T.fail.invalid : T.fail.server;
      })
      .catch(function () {
        status.textContent = T.fail.network;
      })
      .then(function () {
        state.sending = false;
        sendButton.disabled = false;
        sendButton.textContent = T.send;
        form.removeAttribute('aria-busy');
      });
  });

  /** Центр подтвердил сохранение — только теперь форма уступает место благодарности. */
  function done(result) {
    success.textContent = '';
    var heart = el('div', 'fb-success-icon', '✓');
    heart.setAttribute('aria-hidden', 'true');
    success.appendChild(heart);
    success.appendChild(el('h3', 'fb-success-title', T.thanks));
    success.appendChild(el('p', null, T.thanksText));
    var number = el('p', 'fb-number', T.number);
    number.appendChild(el('strong', null, result && result.id ? result.id : ''));
    success.appendChild(number);
    var up = el('button', 'fb-primary', T.top);
    up.type = 'button';
    up.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    });
    success.appendChild(up);
    form.hidden = true;
    success.hidden = false;
    success.classList.toggle('fb-enter', !reduceMotion);
    success.focus({ preventScroll: true });
  }

  root.appendChild(form);
  root.appendChild(success);
  root.classList.add('fb-ready');
  go(1, true);
})();
