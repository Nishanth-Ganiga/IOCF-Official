// Players who have been taken off their board's squad in the IOCF sheet but still had statistics (from earlier series): they are no longer
// shown on the website (Rankings, the player lists built from the statistics, Unlimited Fun). Plain code with no imports, shared by the
// server and the browser. [player name as the statistics spell it (or as the aliases name him), board slug].
//
// To bring one back, delete his line. A name that is only a spelling variant of a current player must NOT be here: give it an alias instead
// (playerAliases.json). The sheet's placeholder rows ("Non Striker", "Dummy") are not handled here.
export const REMOVED_PLAYERS = [
  // taken off the squad after the Trade Window (December 2026): England's Dileep Kumar; Rahul (Scotland) is not on Scotland's list
  ['Dileep Kumar', 'england'],
  ['Dileep Kumar', 'papua-new-guinea'], // (his earlier matches for Papua New Guinea)
  ['Rahul', 'scotland'],
  // Zimbabwe's squad is exactly its tab's 22 players + Chairman and CEO: these seven are not on it (none is Kumar Jyoti Deka, Nikita Das, Akash Duwara or Anurag Nath)
  ['Jyothishman Das', 'zimbabwe'],
  ['Hirak Jyoti Das', 'zimbabwe'],
  ['Jintu Duwara', 'zimbabwe'],
  ['Mintu Nath', 'zimbabwe'],
  ['Prasanta Das', 'zimbabwe'],
  ['Anik Mukherjee', 'zimbabwe'],
  ['Ibrahim Shihab', 'zimbabwe'],
  // West Indies' squad is exactly its tab's 41 players + Chairman and CEO: these are not on it
  ['Vipin Rajashekaran', 'west-indies'],
  ['Niyaz Mohammad', 'west-indies'],
  ['Ameen', 'west-indies'],
  // USA's squad is exactly its tab's 20 players + Chairman and CEO: Bijoy D S is not on it
  ['Bijoy D S', 'usa'],
  // South Africa's squad is exactly its tab's 22 players + its two Chairmen: Debajit (stats under South Africa) is not on it
  ['Debajit', 'south-africa'],
  // Scotland's squad is exactly its tab's 37 players + Chairman and CEO: Dingan and Anoop Mk are not on it
  ['Dingan', 'scotland'],
  ['Anoop Mk', 'scotland'],
  // Qatar's squad is exactly its tab's 26 players + Chairman and CEO: Mehar Ali and Saif Ali are not on it (Arslan Ali Shani is a different player)
  ['Mehar Ali', 'qatar'],
  ['Saif Ali', 'qatar'],
  // Papua New Guinea's squad is exactly its tab's 18 players + Chairman and CEO: these three are not on it (they are not Aman Raj Singh, Anandhu Nandhu or Naveen Gupta)
  ['Prakash Singh Negi', 'papua-new-guinea'],
  ['Ananya Parihar', 'papua-new-guinea'],
  ['Naveen J', 'papua-new-guinea'],
  // Pakistan's squad is exactly its tab's 27 players + Chairman and CEO: Ghamshad Baloch and Khan Mahar are not on it (Wafa Baloch and Maheen Khan are different players)
  ['Ghamshad Baloch', 'pakistan'],
  ['Khan Mahar', 'pakistan'],
  // New Zealand's squad is exactly its tab's 24 players + Chairman and CEO: Vijeth Devadiga and Manish Poojary are not on it (Karthik Devadiga and Nithin Poojari are different players)
  ['Vijeth Devadiga', 'new-zealand'],
  ['Manish Poojary', 'new-zealand'],
  // Netherlands' final squad is its tab's 28 players + Chairman and CEO: these are not on it (Marami Ahmed's lines are under the Netherlands and South Africa)
  ['Jack Dipu', 'netherlands'],
  ['Biki Basistha', 'netherlands'],
  ['Marami Ahmed', 'netherlands'],
  ['Marami Ahmed', 'south-africa'],
  // Italy's squad is exactly its tab's 35 players + Chairman and CEO: Muhammed Ali is not on it
  ['Muhammed Ali', 'italy'],
  // Ireland's squad is exactly its tab's 19 players + Chairman and CEO: Bishwajit Dutta is not on it
  ['Bishwajit Dutta', 'ireland'],
  // India's squad is exactly its tab's 26 players + Chairman and CEO: Rahul Lorance is not on it (Rahul Roy and Rahul Seenu are different players)
  ['Rahul Lorance', 'india'],
  // Canada's squad is exactly its tab's 19 players + Chairman and CEO: Fawad Kapri is not on it (Faizan Kapri and Faraz Kapri are different players)
  ['Fawad Kapri', 'canada'],
  // Australia's squad is exactly its tab's 22 players + Chairman and CEO: Manish Devadiga is not on it (Manish Indoria is a different player)
  ['Manish Devadiga', 'australia'],
  // England's squad is exactly the 21 names of its tab (incl. Chairman and CEO): these four were only in award lists
  ['Aneesh', 'england'],
  ['Rejith Mohan', 'england'],
  ['Shajahan', 'england'],
  ['Sneha Jyothish', 'england'],
  ['Adil Rahman', 'australia'],
  ['Ajay Joseph', 'australia'],
  ['K Srinidhi', 'australia'],
  ['Sourav Chakraborty', 'australia'],
  ['Sunain Mughal', 'australia'],
  ['Abrar Ahmad', 'bangladesh'],
  ['Alamin', 'bangladesh'],
  ['Anu Aeshan', 'bangladesh'],
  ['Ash', 'bangladesh'],
  ['Chintu Saikia', 'bangladesh'],
  ['Hafiz', 'bangladesh'],
  ['Meer Kamran', 'bangladesh'],
  ['Manjeet', 'canada'],
  ['Najibullah', 'canada'],
  ['Badru', 'england'],
  ['Jamshi', 'england'],
  ['Jamshi Tp', 'england'],
  ['Nadirsha Nachu', 'england'],
  ['Sadik', 'england'],
  ['Salimsha', 'england'],
  ['Sreeju', 'england'],
  ['Bilal', 'ireland'],
  ['Kranthi Smith', 'ireland'],
  ['Sunny', 'ireland'],
  ['Arathy', 'italy'],
  ['Dimya', 'italy'],
  ['Haseeb', 'italy'],
  ['Kannaki', 'italy'],
  ['Md Arman', 'italy'],
  ['Shinoj', 'italy'],
  ['Ajmal Khan', 'nepal'],
  ['Visakh', 'nepal'],
  ['Dhrubo Rajbongshi', 'netherlands'],
  ['Harsha', 'new-zealand'],
  ['Kavya', 'new-zealand'],
  ['Muheez', 'new-zealand'],
  ['Naveen J', 'new-zealand'],
  ['Nawman Baig', 'new-zealand'],
  ['Salar Shah', 'new-zealand'],
  ['Samir', 'new-zealand'],
  ['Suman Byndoor', 'new-zealand'],
  ['Nouraiz', 'pakistan'],
  ['Taniya', 'pakistan'],
  ['Abhishek Rana', 'papua-new-guinea'],
  ['Grishav', 'papua-new-guinea'],
  ['Kuldeep Roy', 'papua-new-guinea'],
  ['Muntaz Khan', 'papua-new-guinea'],
  ['Pranjal', 'papua-new-guinea'],
  ['Suhail Ps', 'papua-new-guinea'],
  ['Urmila', 'papua-new-guinea'],
  ['Viraj', 'papua-new-guinea'],
  ['Jahfar', 'qatar'],
  ['Jahfar Cv', 'qatar'],
  ['Nadi Prince', 'qatar'],
  ['Arvind', 'south-africa'],
  ['Bishwajit Dutta', 'south-africa'],
  ['Manav', 'south-africa'],
  ['Prince', 'south-africa'],
  ['Rahil', 'south-africa'],
  ['Rdx', 'south-africa'],
  ['Ayas', 'uae'],
  ['Jin', 'uae'],
  ['Monai', 'uae'],
  ['Suhas', 'uae'],
  ['Varun', 'uae'],
  ['Zaheen', 'uae'],
  ['Anik Mukherjee', 'usa'],
  ['Hasir Javed', 'usa'],
  ['Ibrahim Shihab', 'usa'],
  ['Khatu Jeswani', 'usa'],
  ['Muhammed Umer', 'usa'],
  ['Saad Ahsam', 'usa'],
  ['Shad Mahar', 'usa'],
  ['Waqar Ahmed', 'usa'],
  ['Mishal', 'west-indies'],
  ['Ananya', 'zimbabwe'],
  ['Bijoy D S', 'zimbabwe'],
  ['Jayanath', 'zimbabwe'],
  ['Krathik Mogaveera', 'zimbabwe'],
  ['Majoni Medhi', 'zimbabwe'],
  ['Muneef', 'zimbabwe'],
  ['Rishabh Sarkar', 'zimbabwe'],
  ['Rony Chouhan', 'zimbabwe']
];

const key = (name, board) => `${String(name ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')}|${board ?? ''}`;
const SET = new Set(REMOVED_PLAYERS.map(([n, b]) => key(n, b)));
/** True if this player (statistics name) of this board (slug) has been removed from the website. */
export const isRemoved = (name, board) => SET.has(key(name, board));
