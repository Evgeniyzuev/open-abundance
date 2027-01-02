// Stable season keys, independent of local publishing dates. Only used alongside a translated body.
const titles: Record<string, string[]> = {
  mark_sokolov: [
    "Twenty Minutes Instead of Scrolling", "Mom Asked How Work Was Going", "Four Drafts", "The Guy Who Wrote Back",
    "The Table Went Quiet", "The Day I Couldn’t Be Bothered", "Fifteen Hundred Rubles and Level Three",
    "My Old Team Will See This", "Calling the Guy Who Laid Me Off", "A Week on the Back of a Receipt",
    "Proof I’m Not a Robot", "Friday, a Payment and a Straight Answer",
    "Saturday at the Rental Shop and a Link for Sanya", "Rustam’s Terms and Two Weeks In", "A Workbench from a Stranger",
    "The Ad I Was Scared to Post", "First Sale, First Review", "My First Withdrawal — Is This Real?",
    "Lyokha’s Worries and My Scorecard", "Mom’s Birthday and Aunt Galya", "We’ll Take All Forty", "A Ticket for the 8:20",
    "The Brake Nobody Trusted", "A Neighbor Had the Cable", "Two Yeses on Friday", "Seventeen Messages Before Lunch",
    "Pancakes on a Magnet", "Don’t Wipe Your Hands", "Third Row, by the Light", "Where Shall We Hang It?",
    "The Cost of “On the Way”", "First Callout", "The Receipt", "There You Are", "One Way", "Half a Day",
    "The Knot", "A Card for the Soup", "Fifteen a Day", "Fishing at Four"
  ],
  alina_agitova: [
    "The Gray Coat", "My Idea in Someone Else’s Voice", "You Never Say No", "Fairy Lights in a Courtyard Window",
    "A Gray Coat Among People Full of Light", "The Morning I Couldn’t Get Up", "The Girl in the Photograph",
    "My First Post and a Comment from Sveta", "We Didn’t Talk About Slides", "A Studio Full of Morning Sun",
    "They Asked Me to Prove I Wasn’t a Robot", "Rent, Mom and “Is This a Game?”", "Nine in the Morning and a Link for Katya",
    "Two Yeses and Two Weeks In", "The Morning I Wished For on Day One", "My Name in the Marketplace",
    "Mugs from Samara and My First Review", "A Withdrawal to Make It Real", "What If It Doesn’t Work?",
    "Thirty Candles and One Morning", "Where’s the Cherry?", "A Trial Night", "Swim Caps Required",
    "The Hours I Didn’t Count", "Friday Upstairs", "Could You Do That for Us?", "The Third Cup", "Mom Gets to See It First",
    "Who Takes Your Picture?", "A Morning with My Name on It", "The Teaspoon", "Saturday Without a Camera",
    "The Front Row", "Seven Seconds", "Can I Join In?", "A Cup of My Own",
    "Monday, Before Opening", "The Green Book", "Coffee for One", "The Part Where You’re Little"
  ]
};

export function mentorTitle(key?: string | null) {
  const match = /^mentor:(mark_sokolov|alina_agitova):season-d(\d+)$/.exec(key ?? "");
  return match ? titles[match[1]][Number(match[2]) - 1] : undefined;
}
