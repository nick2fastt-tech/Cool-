// The library's 15 real books (all public domain). Each has its real opening pages.
export const BOOKS = [
  {
    id: 'alice', title: 'Alice\'s Adventures in Wonderland', author: 'Lewis Carroll', year: 1865, genre: 'Fantasy', color: '#2d7dd2',
    pages: [
      'Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do: once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it, "and what is the use of a book," thought Alice "without pictures or conversations?"',
      'So she was considering in her own mind (as well as she could, for the hot day made her feel very sleepy and stupid), whether the pleasure of making a daisy-chain would be worth the trouble of getting up and picking the daisies, when suddenly a White Rabbit with pink eyes ran close by her.',
      'There was nothing so very remarkable in that; nor did Alice think it so very much out of the way to hear the Rabbit say to itself, "Oh dear! Oh dear! I shall be late!"',
    ],
  },
  {
    id: 'tomsawyer', title: 'The Adventures of Tom Sawyer', author: 'Mark Twain', year: 1876, genre: 'Adventure', color: '#c0392b',
    pages: [
      '"TOM!" No answer. "TOM!" No answer. "What\'s gone with that boy, I wonder? You TOM!" No answer.',
      'The old lady pulled her spectacles down and looked over them about the room; then she put them up and looked out under them. She seldom or never looked through them for so small a thing as a boy; they were her state pair, the pride of her heart, and were built for "style," not service.',
    ],
  },
  {
    id: 'treasure', title: 'Treasure Island', author: 'Robert Louis Stevenson', year: 1883, genre: 'Adventure', color: '#8e5a2b',
    pages: [
      'Squire Trelawney, Dr. Livesey, and the rest of these gentlemen having asked me to write down the whole particulars about Treasure Island, from the beginning to the end, keeping nothing back but the bearings of the island, and that only because there is still treasure not yet lifted, I take up my pen in the year of grace 17— and go back to the time when my father kept the Admiral Benbow inn and the brown old seaman with the sabre cut first took up his lodging under our roof.',
    ],
  },
  {
    id: 'oz', title: 'The Wonderful Wizard of Oz', author: 'L. Frank Baum', year: 1900, genre: 'Fantasy', color: '#27ae60',
    pages: [
      'Dorothy lived in the midst of the great Kansas prairies, with Uncle Henry, who was a farmer, and Aunt Em, who was the farmer\'s wife. Their house was small, for the lumber to build it had to be carried by wagon many miles.',
      'There were four walls, a floor and a roof, which made one room; and this room contained a rusty looking cookstove, a cupboard for the dishes, a table, three or four chairs, and the beds.',
    ],
  },
  {
    id: 'peterpan', title: 'Peter Pan', author: 'J. M. Barrie', year: 1911, genre: 'Fantasy', color: '#16a085',
    pages: [
      'All children, except one, grow up. They soon know that they will grow up, and the way Wendy knew was this. One day when she was two years old she was playing in a garden, and she plucked another flower and ran with it to her mother.',
      'I suppose she must have looked rather delightful, for Mrs. Darling put her hand to her heart and cried, "Oh, why can\'t you remain like this for ever!" This was all that passed between them on the subject, but henceforth Wendy knew that she must grow up. You always know after you are two. Two is the beginning of the end.',
    ],
  },
  {
    id: 'secretgarden', title: 'The Secret Garden', author: 'Frances Hodgson Burnett', year: 1911, genre: 'Classic', color: '#6aa84f',
    pages: [
      'When Mary Lennox was sent to Misselthwaite Manor to live with her uncle everybody said she was the most disagreeable-looking child ever seen. It was true, too.',
      'She had a little thin face and a little thin body, thin light hair and a sour expression. Her hair was yellow, and her face was yellow because she had been born in India and had always been ill in one way or another.',
    ],
  },
  {
    id: 'callwild', title: 'The Call of the Wild', author: 'Jack London', year: 1903, genre: 'Adventure', color: '#5d6d7e',
    pages: [
      'Buck did not read the newspapers, or he would have known that trouble was brewing, not alone for himself, but for every tide-water dog, strong of muscle and with warm, long hair, from Puget Sound to San Diego.',
      'Because men, groping in the Arctic darkness, had found a yellow metal, and because steamship and transportation companies were booming the find, thousands of men were rushing into the Northland.',
    ],
  },
  {
    id: 'littlewomen', title: 'Little Women', author: 'Louisa May Alcott', year: 1868, genre: 'Classic', color: '#b84d7e',
    pages: [
      '"Christmas won\'t be Christmas without any presents," grumbled Jo, lying on the rug. "It\'s so dreadful to be poor!" sighed Meg, looking down at her old dress.',
      '"I don\'t think it\'s fair for some girls to have plenty of pretty things, and other girls nothing at all," added little Amy, with an injured sniff. "We\'ve got Father and Mother, and each other," said Beth contentedly from her corner.',
    ],
  },
  {
    id: 'anne', title: 'Anne of Green Gables', author: 'L. M. Montgomery', year: 1908, genre: 'Classic', color: '#e67e22',
    pages: [
      'Mrs. Rachel Lynde lived just where the Avonlea main road dipped down into a little hollow, fringed with alders and ladies\' eardrops and traversed by a brook that had its source away back in the woods of the old Cuthbert place.',
    ],
  },
  {
    id: 'timemachine', title: 'The Time Machine', author: 'H. G. Wells', year: 1895, genre: 'Science Fiction', color: '#34495e',
    pages: [
      'The Time Traveller (for so it will be convenient to speak of him) was expounding a recondite matter to us. His grey eyes shone and twinkled, and his usually pale face was flushed and animated.',
      'The fire burned brightly, and the soft radiance of the incandescent lights in the lilies of silver caught the bubbles that flashed and passed in our glasses.',
    ],
  },
  {
    id: 'pride', title: 'Pride and Prejudice', author: 'Jane Austen', year: 1813, genre: 'Classic', color: '#9b59b6',
    pages: [
      'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.',
      'However little known the feelings or views of such a man may be on his first entering a neighbourhood, this truth is so well fixed in the minds of the surrounding families, that he is considered as the rightful property of some one or other of their daughters.',
    ],
  },
  {
    id: 'junglebook', title: 'The Jungle Book', author: 'Rudyard Kipling', year: 1894, genre: 'Adventure', color: '#1e8449',
    pages: [
      'It was seven o\'clock of a very warm evening in the Seeonee hills when Father Wolf woke up from his day\'s rest, scratched himself, yawned, and spread out his paws one after the other to get rid of the sleepy feeling in their tips.',
      'Mother Wolf lay with her big gray nose dropped across her four tumbling, squealing cubs, and the moon shone into the mouth of the cave where they all lived.',
    ],
  },
  {
    id: 'carol', title: 'A Christmas Carol', author: 'Charles Dickens', year: 1843, genre: 'Classic', color: '#922b21',
    pages: [
      'Marley was dead: to begin with. There is no doubt whatever about that. The register of his burial was signed by the clergyman, the clerk, the undertaker, and the chief mourner. Scrooge signed it.',
      'And Scrooge\'s name was good upon \'Change, for anything he chose to put his hand to. Old Marley was as dead as a door-nail.',
    ],
  },
  {
    id: 'sherlock', title: 'The Adventures of Sherlock Holmes', author: 'Arthur Conan Doyle', year: 1892, genre: 'Mystery', color: '#2c3e50',
    pages: [
      'To Sherlock Holmes she is always THE woman. I have seldom heard him mention her under any other name. In his eyes she eclipses and predominates the whole of her sex.',
    ],
  },
  {
    id: 'blackbeauty', title: 'Black Beauty', author: 'Anna Sewell', year: 1877, genre: 'Classic', color: '#1b1f3b',
    pages: [
      'The first place that I can well remember was a large pleasant meadow with a pond of clear water in it. Some shady trees leaned over the pond, and rushes and water-lilies grew at the deep end.',
      'Over the hedge on one side we looked into a plowed field, and on the other we looked over a gate at our master\'s house, which stood by the roadside.',
    ],
  },
];

export function searchBooks(q) {
  const s = (q || '').trim().toLowerCase();
  if (!s) return BOOKS;
  return BOOKS.filter((b) => (b.title + ' ' + b.author + ' ' + b.genre + ' ' + b.year).toLowerCase().includes(s));
}
