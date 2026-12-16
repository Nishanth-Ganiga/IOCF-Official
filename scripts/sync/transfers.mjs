// Players who have moved to another board. The sheet may still list them (or their awards) under the board they left; here they are
// moved: their player entry, with the awards recorded on it, goes to the new board and disappears from the old one. This is applied on
// every sync, so it keeps holding until the line is removed (remove it if the player ever returns). Board names as in the sheet's tabs.
// `into` names the entry on the new board when it is spelt differently.
export const TRANSFERS = [
  { name: 'Bhavin Kumar', from: 'Pakistan', to: 'South Africa' },
  // Adithya Mahajan ("Aditya" in the scorer exports) played for these boards and is on South Africa's roster (he went to the USA and came back)
  { name: 'Adithya Mahajan', from: 'Bangladesh', to: 'South Africa', into: 'Aditya Mahajan' },
  { name: 'Adithya Mahajan', from: 'Qatar', to: 'South Africa', into: 'Aditya Mahajan' },
  { name: 'Adithya Mahajan', from: 'USA', to: 'South Africa', into: 'Aditya Mahajan' },
  { name: 'Siddharth V Jain', from: 'South Africa', to: 'Bangladesh' },
  // Karthik Verma ("Karthik Varma" in the scorer exports) played for England and joined Ireland (England's tab marks him "Removed")
  { name: 'Karthik Verma', from: 'England', to: 'Ireland' },
  { name: 'Karthik Varma', from: 'England', to: 'Ireland', into: 'Karthik Verma' },
  // Shib Asis ("Shibasis" on South Africa's list) is on New Zealand's list only; his South Africa entry is merged into it
  { name: 'Shibasis', from: 'South Africa', to: 'New Zealand', into: 'Shib Asis' },
  { name: 'Sai Naveen', from: 'Australia', to: 'Bangladesh' },
  { name: 'Aniket Gavit', from: 'England', to: 'New Zealand' },
  { name: 'Mudasir Ali', from: 'Qatar', to: 'Pakistan' },
  { name: 'Mudasir Ali', from: 'Pakistan', to: 'Spain', into: 'Mudasir Zaffar' }, // the same person: now on Spain's list as Mudasir Zaffar
  { name: 'Mudasir Ali', from: 'Spain', to: 'Spain', into: 'Mudasir Zaffar' }, // (his umpire entry on Spain's sheet is under the old name)
  { name: 'Harsh Dubey', from: 'Bangladesh', to: 'USA' },
  { name: 'Harsh Dubey', from: 'Australia', to: 'USA' },
  { name: 'Muhammad Touqeer', from: 'Qatar', to: 'Spain' },
  // Marami ("Marami Ahmed" in the scorer exports and in the Netherlands tabs' awards) is now on the USA roster
  // Mexico's new board: Ali Khan (chairman) came from Bangladesh, Ashfaq Hosain (CEO) from the USA
  { name: 'Ali Khan', from: 'Bangladesh', to: 'Mexico' },
  { name: 'Ashfaq Hosain', from: 'USA', to: 'Mexico' },
  // Siddharth V Jain ("Sidd V Jain" on some lists) played for Bangladesh, South Africa and Australia; he is now one player on Mexico
  ...['Bangladesh', 'South Africa', 'Australia'].flatMap((from) => [
    { name: 'Siddharth V Jain', from, to: 'Mexico' },
    { name: 'Sidd V Jain', from, to: 'Mexico', into: 'Siddharth V Jain' },
  ]),
  // Akshay played for Italy and is now on Japan's roster (his Japan entry is the one kept)
  { name: 'Akshay', from: 'Italy', to: 'Japan', into: "Akshay'z" }, // (Japan's list spells him "Akshay'z")
  // moves the sheet records in the trade notes ("Hizbullah to Spain: Free", "Naveen to PNG", "Sujith to Portugal", "Kaushik to BD", "Suleman to USA", "Huzaifa to USA")
  { name: 'Hizbullah Sahito', from: 'Pakistan', to: 'Spain' },
  { name: 'Naveen Gupta', from: 'Canada', to: 'Papua New Guinea' },
  { name: 'Naveen Gupta', from: 'New Zealand', to: 'Papua New Guinea' },
  { name: 'Sujith Kumar', from: 'England', to: 'Portugal' },
  { name: 'Kaushik Kalita', from: 'South Africa', to: 'Bangladesh' },
  { name: 'Suleman Haider', from: 'Qatar', to: 'USA' },
  { name: 'Huzaifa Imran', from: 'Qatar', to: 'USA' },
  // moves confirmed by the administrator
  { name: 'Christy Royson', from: 'Nepal', to: 'Afghanistan' },
  { name: 'Kashif Ramzan', from: 'Nepal', to: 'Afghanistan' },
  { name: 'Farhan Mallick', from: 'Qatar', to: 'Afghanistan' },
  { name: 'Malik Zubair', from: 'Qatar', to: 'Australia' },
  { name: 'Toby Joseph', from: 'England', to: 'New Zealand', into: 'Toby Jospeh' }, // (the sheet spells him "Jospeh" on New Zealand's list)
  { name: 'Saubhagya Gupta', from: 'Australia', to: 'South Africa' },
  { name: 'Anand Kumar', from: 'Australia', to: 'Mexico' },
  // (the two Abhijiths, on England and on the UAE, are two different people)
  // (Marami is not on the USA's squad list any more, so there is no transfer for him: he is on no board's squad)
  { name: 'Anas Asim', from: 'Qatar', to: 'Spain' }, // already on Spain's list; his Qatar entry is an earlier board
  // Waqas Mughal went Bangladesh → Nepal and came back ("Waqas to Bangladesh" in Nepal's trades): he is on Bangladesh's roster now
  { name: 'Waqas Mughal', from: 'Nepal', to: 'Bangladesh' },
  { name: 'Waqas Mughal', from: 'Australia', to: 'Bangladesh' }, // his Australia entry is an earlier board
  { name: 'Rima Naskar Sona', from: 'Pakistan', to: 'Australia' },
  { name: 'Rima Roy', from: 'Pakistan', to: 'Australia', into: 'Rima Naskar Sona' },
];

// Boards whose squad is EXACTLY the player list in their own tab (plus their chairman and CEO, and players moved to them above): a name that
// only turns up in the tab's award or record lists is not added as a player. (Other boards still list such names, because stats links
// (playerAliases.json) were made to them; they are added here one board at a time once those links have been checked.)
export const SQUAD_ONLY_BOARDS = ['England', 'Afghanistan', 'Australia', 'Bangladesh', 'Canada', 'India', 'Ireland', 'Italy', 'Japan', 'Mexico', 'Nepal', 'Netherlands', 'New Zealand', 'Pakistan', 'Papua New Guinea', 'Portugal', 'Qatar', 'Scotland', 'South Africa', 'Spain', 'Sri Lanka', 'UAE', 'USA', 'West Indies', 'Zimbabwe'];

// A name the sheet's Chairman / CEO line spells wrongly: shown as the administrator wants it (until the sheet is corrected). { wrong: right }
export const NAME_FIXES = { 'Midhun Manial': 'Midhun Manilal' };

// The same person listed twice on one board under different spellings: the entries are merged into `keep` (with their awards).
export const MERGES = [
  { board: "Mexico", keep: "Siddharth V Jain", drop: ["Sidd V Jain"] },
  { board: "Australia", keep: "Anand Ajikumar", drop: ["Anandan Ajikumar"] },
  { board: "Australia", keep: "Muhammad Noor", drop: ["Mohammaed Noor"] },
  { board: "Bangladesh", keep: "Tanusri Dutta", drop: ["Tansuri Dutta"] },
  { board: "Bangladesh", keep: "Ppb", drop: ["Princhi Bora", "Princhi Pratim Bora", "Princhi"] }, // (his squad name is "Ppb"; the others are award-list spellings)
  { board: "South Africa", keep: "Aditya Mahajan", drop: ["Adithya Mahajan"] },
  { board: "Canada", keep: "Shahnawaz Ms", drop: ["Sahnavaz"] },
  { board: "India", keep: "Gopikrishnan SV", drop: ["Gopi"] }, // ("Gopi" in the award lists is the same player)
  { board: "India", keep: "Farhaan", drop: ["Farhan"] }, // (the board's list spells him "Farhaan")
  { board: "Italy", keep: "Subaida Subi", drop: ["Subi"] },
  { board: "Italy", keep: "Renjini", drop: ["Rejini"] },
  { board: "New Zealand", keep: "Hrushikesh Dinkar", drop: ["Hrushikesh HD"] }, // (award-list spellings of two squad players)
  { board: "New Zealand", keep: "Aseem Abd", drop: ["Azeem"] },
  { board: "Netherlands", keep: "Dipak Das", drop: ["Deepak Das"] }, // (the board's list spells him "Dipak Das")
  { board: "Qatar", keep: "Muhammad Ahmed Mughal", drop: ["Ahmed Mughal"] }, // (an award-list spelling)
  { board: "Pakistan", keep: "Muhammad Ahmad", drop: ["Muhammad Ahmed"] }, // (an award-list spelling)
  { board: "Pakistan", keep: "Rima Naskar Sona", drop: ["Rima Roy"] },
  { board: "Portugal", keep: "Mubashir", drop: ["Mubhashir"] },
  { board: "Scotland", keep: "Thebseer", drop: ["Thesbeer"] },
  { board: "Scotland", keep: "Abhinand", drop: ["Abhi"] },
  { board: "South Africa", keep: "Rahul Mohapatra", drop: ["Rahul Mahapatra"] }, // (the board's list spells him "Mohapatra")
  { board: "South Africa", keep: "Saketh Balne", drop: ["Saketh balne", "Saketh B", "Saketh"] },
  { board: "South Africa", keep: "Kaushik Jagadesan", drop: ["Kaushik"] },
  { board: "South Africa", keep: "Shajahan66", drop: ["Shajahan", "Shahjahan"] },
  { board: "Zimbabwe", keep: "Jyothishman Das", drop: ["Jyotishman Das"] },
  { board: "Zimbabwe", keep: "Mriganka Marle", drop: ["Mriganka Marley"] },
];

// An umpire listed under the same name on several boards is merged into one entry. It sits on the board where he officiated most, unless
// he is named here: the board he is on now. Applies to the umpire list only.
// Umpires who joined before their board's sheet has an umpire table: listed on the board with an empty record until the sheet has their rows.
export const EXTRA_UMPIRES = [{ name: 'Talha Arain', board: 'Afghanistan' }];

export const UMPIRE_BOARDS = { yasiniqbal: 'Bangladesh' };
