/** All user-facing copy and tunables live here. */
export const CONFIG = {
  title: 'The Daily Ditto',
  tagline: 'An advice generator · Press print',
  credit: { label: 'Designed by', name: 'Fritz Mauring', email: 'thurnz79@gmail.com', url: 'https://www.linkedin.com/in/fritzmauring' },
  another: 'Print another',
  sheetHeader: 'Daily advice',
  sheetFooter: 'turn again tomorrow',
  /** ms of no interaction before the machine prints one by itself; 0 = never. */
  autoPrintMs: 7000,
  adviceUrl: 'https://api.adviceslip.com/advice',
  /**
   * Used when the API is unreachable, and for the two older copies already
   * lying in the tray when the page loads.
   */
  fallbackAdvice: [
    'Finish the ugly version first.',
    'Start before you feel ready.',
    'Make it simpler than it needs to be.',
    'Trust the second thought.',
    'Ask the question you think is obvious.',
    'Rest is part of the work.',
    'Small steps still count.',
    'Say no to protect your yes.',
    'Write it down before it disappears.',
    'Show your work early.',
    'Take the walk. The idea will follow.',
    'Fix one thing today.',
    'Be kind to the person learning.',
    'Do the boring part well.',
    'Measure twice. Ship once.',
    'Keep the promise you made yourself.',
    'Copy less. Notice more.',
    'Let it be good enough to share.',
    'Begin with the hardest five minutes.',
    'Clear the desk, then the head.',
    'Every expert started confused.',
    'Pick one. Go.',
    'Water the slow ideas.',
    'Leave room for luck.',
    'Ink dries. Keep going.',
    'Leave it better than you found it.',
    'Make the first mark.',
    'Ask for help sooner.',
    'Choose the kind version.',
    'Turn the crank again tomorrow.',
  ],
} as const
