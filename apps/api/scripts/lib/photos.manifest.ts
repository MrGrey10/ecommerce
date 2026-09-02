export type PhotoSource = 'commons' | 'unsplash';

export interface PhotoEntry {
  key: string;
  source: PhotoSource;
  ref: string;
  alt: { uk: string; en: string };
}

export const photoManifest: PhotoEntry[] = [
  {
    key: 'ring-solitaire',
    source: 'commons',
    ref: 'File:Chelsea-solitaire-engagement-ring-oval-3-rows-pave-18k-white-gold.jpg',
    alt: {
      uk: 'Каблучка з білого золота з діамантом овальної огранки',
      en: 'White gold ring with an oval-cut diamond',
    },
  },
  {
    key: 'ring-sapphire',
    source: 'commons',
    ref: 'File:Kai-Montana-sapphire-diamond-engagement-ring-Sydney-jeweller-Lizunova-Fine-Jewels-NSW-Australia.jpg',
    alt: {
      uk: 'Каблучка із сапфіром і діамантами',
      en: 'Sapphire and diamond ring',
    },
  },
  {
    key: 'ring-band',
    source: 'commons',
    ref: 'File:Gold wedding ring.jpg',
    alt: { uk: 'Золота обручка', en: 'Gold wedding band' },
  },
  {
    key: 'ring-signet',
    source: 'commons',
    ref: 'File:Finger ring (FindID 88175).jpg',
    alt: { uk: 'Золота каблучка-печатка', en: 'Gold signet ring' },
  },
  {
    key: 'earrings-sapphire',
    source: 'commons',
    ref: 'File:Gold Earring with Pearls and Sapphires MET sf17-190-145-146.jpg',
    alt: {
      uk: 'Золоті сережки з перлами та сапфірами',
      en: 'Gold earrings with pearls and sapphires',
    },
  },
  {
    key: 'chain-silver',
    source: 'commons',
    ref: 'File:Necklace, chain MET SF2213969.jpg',
    alt: { uk: 'Ланцюжок', en: 'Chain necklace' },
  },
  {
    key: 'pendant-opal',
    source: 'commons',
    ref: 'File:A simple opal pendant.jpg',
    alt: { uk: 'Підвіска з опалом у золотій оправі', en: 'Opal pendant in a gold setting' },
  },
  {
    key: 'necklace-gold',
    source: 'commons',
    ref: 'File:Gold necklace MET DP336810.jpg',
    alt: { uk: 'Золоте намисто', en: 'Gold necklace' },
  },
  {
    key: 'bracelet-gold',
    source: 'commons',
    ref: 'File:Gold bracelet MET DT333008.jpg',
    alt: { uk: 'Золотий браслет', en: 'Gold bracelet' },
  },
  {
    key: 'hero-editorial',
    source: 'unsplash',
    ref: 'gold jewelry editorial still life',
    alt: { uk: 'Золоті прикраси', en: 'Gold jewelry' },
  },
  {
    key: 'hero-workshop',
    source: 'unsplash',
    ref: 'jewellery workshop goldsmith hands',
    alt: { uk: 'Ювелірна майстерня', en: 'Jewelry workshop' },
  },
  {
    key: 'editorial-portrait',
    source: 'unsplash',
    ref: 'woman wearing gold necklace portrait',
    alt: { uk: 'Прикраси на моделі', en: 'Jewelry worn by a model' },
  },
];
