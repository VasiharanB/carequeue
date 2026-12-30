const en = {
  range: '{{a}} to {{b}}',
  back: 'Back',
  loading: 'Loading',
  reconnecting: 'Connection lost. Trying again. Times may be old.',
  signOut: 'Sign out',
  room: 'Room {{room}}',
  token: 'Token {{token}}',
  estimates: 'Times are estimates. We check them again if anything changes.',

  signIn: {
    intro: 'Book a visit, follow your turn, and see your choices if the doctor is late.',
    phone: 'Phone number', password: 'Password', name: 'Your name',
    passwordHint: 'At least 8 characters',
    submit: 'Sign in', create: 'Create account',
    toCreate: 'New here? Create an account', toSignIn: 'I have an account',
    demo: 'Continue as {{name}} (demo)',
    demoNote: 'Demo clinic. Every person and visit here is made up.',
  },

  home: {
    headline: 'Wait less. Keep your day.', title: 'Which doctor do you need?',
    yourVisits: 'Your visits', book: 'Book a visit', past: 'Past visits',
    away: 'Not available today',
    helpTitle: 'Not sure, or no phone?',
    help: 'The front desk can book and check in for you. If this is an emergency, tell any staff member now.',
    settings: 'Language and accessibility',
  },
  status: {
    booked: 'Booked', waiting: 'In the queue', called: 'Go in now', in_room: 'With the doctor',
    completed: 'Finished', cancelled: 'Cancelled', missed: 'Missed your call',
  },

  time: {
    title: 'Choose a time', full: '{{time}} full', none: 'No free times on this day.',
    later: 'See more days',
    note: 'This is your appointment time. The doctor may see you a little later. We show an estimate on the day.',
    continue: 'Continue', with: '{{time}} with {{doctor}}',
  },

  plan: {
    bar: 'Your time',
    title: 'Do you need to leave by a certain time?',
    intro: 'You can skip this. If the doctor is delayed, we use it to show what the delay changes for you.',
    leave_by: 'I need to leave by', transport_at: 'My bus, train or ride leaves at',
    caregiver_until: 'The person with me can stay until', none: 'No fixed time',
    other: 'Another appointment that day', otherHint: 'Only ones already booked, such as a test',
    otherName: 'What is it?', otherTime: 'Time', add: 'Add it', remove: 'Remove {{name}}',
    fromClinic: 'Added by the clinic',
    privacy: 'Only you and clinic staff helping with your visit can see this. You can change or remove it at any time.',
    saveBook: 'Save and book', skipBook: 'Skip and book', save: 'Save',
  },

  day: {
    title: 'Your day', fits: 'Everything fits', overlap: 'May overlap', clash: 'Does not fit',
    doctor: '{{name}}', leave_by: 'Leave by {{time}}', transport_at: 'Ride at {{time}}',
    caregiver_until: 'Helper until {{time}}',
    change: 'Change my time details', add: 'Add my time details',
  },
  clash: {
    leave_by: 'You may not finish before {{time}}, when you need to leave.',
    transport_at: 'You may not finish before your ride at {{time}}.',
    caregiver_until: 'You may not finish before {{time}}, when the person with you has to go.',
    commitment: '{{name}} at {{time}} may overlap your doctor visit.',
  },

  booked: {
    title: 'You’re booked for {{time}}', onDay: 'On the day',
    s1: 'Check in when you arrive', s1d: 'Scan the code at the door, or tell the front desk.',
    s2: 'Follow your turn on your phone', s2d: 'We tell you when you can step out and when to come back.',
    s3: 'See {{doctor}}', s3d: 'Room {{room}}',
    arrived: 'I’ve reached the clinic', cancel: 'Cancel this visit',
    cancelTitle: 'Cancel this visit?', cancelText: 'Your {{time}} time will be given up. This cannot be undone.',
    cancelYes: 'Yes, cancel it', cancelNo: 'Keep my visit', move: 'Ask for another time',
  },

  checkin: {
    bar: 'Check in', title: 'Are you at the clinic?',
    intro: 'Check in so {{doctor}}’s team knows you’re here.',
    scan: 'Point your phone’s camera at the code by the door, and open the link.',
    code: 'Or type the code shown under it', submit: 'Check in',
    demo: 'Demo code: {{code}}', none: 'You have no visit to check in for today.',
  },

  turn: {
    bar: 'My turn', yourToken: 'Your token',
    ahead_zero: 'You’re next', ahead_one: '{{count}} person before you', ahead_other: '{{count}} people before you',
    likely: 'Likely {{range}}', updated: 'Updated {{time}}', you: 'You',
    inside: 'Token {{token}} is with the doctor',
    stepTitle: 'You can step out',
    step_one: 'Stay close by. We alert you when 1 person is before you.',
    step_other: 'Stay close by. We alert you when {{count}} people are before you.',
    stepOut: 'I’m stepping out', steppedTitle: 'You told us you stepped out',
    imBack: 'I’m back in the waiting area',
    comeBack: 'Come back to the clinic now', comeBackText: 'Wait near Room {{room}}. We alert you here when it’s your turn.',
    moreTime: 'Need more time?', moreTimeText: 'Tell the front desk. They can let the next person go first.',
    options: 'See my options', urgent: 'An urgent case is being seen first',
    urgentText: 'Your time range has been updated.',
    away: '{{doctor}} is not available right now', awayText: 'Your place is kept. The front desk can help you.',
  },
  now: {
    title: 'It’s your turn', go: 'Go to Room {{room}}', ready: '{{doctor}} is ready for you.',
    inRoom: 'You’re with {{doctor}}', inRoomText: 'We’ll ask how it went when you finish.',
  },
  missed: {
    title: 'You missed your call, but you can still be seen',
    text: 'Token {{token}} was called at {{time}}.',
    rejoinTitle: 'If you rejoin now', rejoinText: 'You go back into the queue after the next few people.',
    rejoin: 'Rejoin the queue', another: 'Ask for another time',
  },
  done: {
    title: 'Your visit is finished', text: 'Thank you for waiting with us.', feedback: 'Tell us how this went',
    home: 'Go to home', cancelled: 'This visit was cancelled',
  },

  delay: {
    chip: 'Delay, updated {{time}}', title: '{{doctor}} is running about {{minutes}} minutes late',
    late: 'minutes late', message: 'Message from the clinic', changes: 'What it changes for you', was: 'It was {{range}}', now: 'Now likely {{range}}',
    safe: 'Your place is safe', safeText: 'You keep token {{token}}. Nothing changes unless you ask.',
    fits: 'Your visit still fits your day.', noLimits: 'Tell us when you need to leave, and we can check if the visit still fits.',
    keep: 'Keep my place', cleared: 'The delay is over', clearedText: 'Your time range has been updated.',
  },

  options: {
    bar: 'Your options', title: 'Choose what works for you',
    intro: 'Times are estimates from {{time}}. Staff confirm any change of time.',
    stay: 'Stay in the waiting area', wait: 'Wait elsewhere and come back',
    waitText: 'Be back by {{time}}. We also alert you when your turn is close.',
    later: 'Ask for a later time', laterText: 'You keep today’s place until reception confirms the new time.',
    today: 'Today', noneLater: 'No later times are free in the next few days.',
    help: 'Ask reception to help', helpText: 'They can plan the rest of your visit with you.',
    helpTest: 'They can ask the doctor and the lab if this can go first: {{name}}.',
    finish: 'Finish about', more: 'More times', fits: 'Fits your day', staff: 'Staff need to check',
    choose: 'Choose this', ask: 'Ask for help', worse: 'If you feel worse while waiting, tell any staff member straight away.',
    closed: 'You are not in the queue now, so there is nothing to change here.',
  },
  confirm: {
    bar: 'Another time', title: 'Ask for {{when}}?', intro: 'Reception checks the time before anything changes.',
    have: 'You have now', kept: 'Kept until the new time is confirmed', want: 'You are asking for',
    same: 'Stays the same', send: 'Send request', back: 'Go back to options',
  },
  move: {
    checking: 'Reception is checking {{when}}', still: 'You still have token {{token}}',
    stillText: 'If the new time isn’t possible, nothing changes.',
    s1: 'Request sent', s2: 'Reception checks the time', s2d: 'We alert you when they answer.',
    s3: 'You get the answer here', s3d: 'Your place now is released only if the new time is confirmed.',
    cancel: 'Cancel request and keep my place',
    offer: 'Reception offers {{when}}', offerText: 'Your visit stays at {{time}} unless you accept.',
    accept: 'Accept the new time', decline: 'No, keep my time',
    confirmed: '{{when}} is confirmed', confirmedText: 'Reception confirmed your new time. Check in again when you come back.',
    declined: '{{when}} isn’t available', declinedText: 'You still have your place. Nothing has changed.',
    all: 'See all options', ok: 'OK',
  },
  help: {
    title: 'Reception is looking at your day', asked: 'Reception has your request',
    askedText: 'They can see your time details.', check: 'The doctor and lab check the order',
    checkText: 'Only they can decide if a test can go first.', choose: 'You choose whether to accept',
    chooseText: 'Nothing changes without your yes.', cancel: 'Cancel this request',
    still: 'Your visit and your token stay as they are for now.',
    offer: '{{name}} can go first', offerText: 'The doctor and the lab have agreed.',
    newDay: 'Your new day', yes: 'Yes, go to the test first', no: 'No, keep my first plan',
    refused: 'The test can’t go first', refusedText: 'The doctor wants to see you before the test. Your place is unchanged.',
    done: 'Reception has finished your request',
  },

  feedback: {
    bar: 'Feedback', title: 'How did today go?', intro: 'Three short questions. Your answers don’t affect your care.',
    knew: 'Did you know what was happening while you waited?', yes: 'Yes, the whole time', partly: 'Some of the time', no: 'No',
    inTime: 'Did you finish in time for the rest of your day?', inYes: 'Yes', inNo: 'No', noLimit: 'I didn’t have a time limit',
    comment: 'Anything we should fix?', commentHint: 'Please leave out your illness or medicines.',
    send: 'Send feedback', skip: 'Skip', thanks: 'Thank you. The clinic will read this.',
    thanksText: 'Your name is not shown with your answers.',
  },
  settings: {
    language: 'Language / மொழி', both: 'Delay messages always show both languages.',
    easier: 'Make it easier to use', large: 'Larger text', largeText: 'Bigger words and buttons on every screen',
    voice: 'Read messages aloud', voiceText: 'Where your phone supports the language',
    noVoice: 'This phone has no voice for this language.', test: 'Alerts will be read aloud.',
    vibrate: 'Vibrate for alerts', vibrateText: 'On phones that allow it',
  },

  error: {
    error: 'Something went wrong. Please try again.', offline: 'No connection. Check your internet and try again.',
    invalid: 'Please check what you entered.', wrong_sign_in: 'That phone number or password isn’t right.',
    phone_in_use: 'This phone number already has an account.', throttled: 'Too many tries. Wait a minute.',
    slot_taken: 'That time was just taken. Please choose another.', already_booked: 'You already have a visit with this doctor that day.',
    doctor_unavailable: 'This doctor isn’t available right now.', wrong_code: 'That code isn’t right. Check the poster by the door.',
    not_today: 'You can check in on the day of your visit.', already_checked_in: 'You’re already checked in.',
    visit_not_movable: 'This visit can’t be changed now.', request_already_open: 'You already have a request waiting for an answer.',
    request_closed: 'This request has already been answered.', queue_changed: 'The queue just changed. Here is the latest.',
    must_wait_inside: 'This clinic asks you to wait inside.', time_passed: 'That time has passed.',
    not_found: 'We couldn’t find that.', not_checked_in: 'Please check in first.', permission_denied: 'Your account can’t do this.',
    feedback_given: 'You have already sent feedback for this visit.', visit_not_finished: 'You can send feedback after your visit.',
  },
}

type Words<T> = { [K in keyof T]: T[K] extends string ? string : Words<T[K]> }
export type Translation = Words<typeof en>
export default en
