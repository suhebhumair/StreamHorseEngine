const fs = require('fs');
const path = require('path');
const db = require('../backend/src/db');
const { recalculateEntityFollowers } = require('../backend/src/scrapers/enrich');

// 1. Create a safe backup of network.db first
const dbPath = path.resolve(__dirname, '../backend/data/network.db');
const backupDir = path.resolve(__dirname, '../backend/backups');
if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupPath = path.join(backupDir, `network_backup_pre_collabs_${timestamp}.db`);
fs.copyFileSync(dbPath, backupPath);
console.log(`[Backup] Safe database backup created at: ${backupPath}`);

const creators = [
  {
    handle: 'celinepaolini',
    name: 'Céline Paolini',
    category: 'Sporting & Competition',
    disciplines: 'Show Jumping, Equestrian Lifestyle, Classical Music & Equestrian Arts',
    country: 'Canada',
    email: 'contact@celinepaolini.org',
    socials: [
      { platform: 'instagram', handle: 'celinepaolini', followers: 866000, url: 'https://www.instagram.com/celinepaolini/' },
      { platform: 'tiktok', handle: 'celinepaolini', followers: 1000000, url: 'https://www.tiktok.com/@celinepaolini' }
    ]
  },
  {
    handle: 'turkiyeatciftlikleri',
    name: 'At Çiftlikleri Türkiye (Mehmet Dursun)',
    category: 'Tourism & Retreats',
    disciplines: 'Horse Farm Tourism, Equestrian Travel Guide, Horse Stables Directory',
    country: 'Turkey',
    email: 'turkiyeatciftlikleri@gmail.com',
    socials: [
      { platform: 'instagram', handle: 'turkiyeatciftlikleri', followers: 227000, url: 'https://www.instagram.com/turkiyeatciftlikleri/' },
      { platform: 'tiktok', handle: 'turkiyeatciftlikleri', followers: 4075, url: 'https://www.tiktok.com/@turkiyeatciftlikleri' }
    ]
  },
  {
    handle: 'keo_pferdereitenhurghada',
    name: 'Keo Pferdereiten Hurghada',
    category: 'Tourism & Retreats',
    disciplines: 'Beach Riding, Red Sea Swimming with Horses, Mindful Horsemanship, Desert Excursions',
    country: 'Egypt',
    socials: [
      { platform: 'instagram', handle: 'keo_pferdereitenhurghada', followers: 1810, url: 'https://www.instagram.com/keo_pferdereitenhurghada/' }
    ]
  },
  {
    handle: 'meamo_horse_stable',
    name: 'Ameen Mohamed Ali (Meamo Horse Stable)',
    category: 'Tourism & Retreats',
    disciplines: 'Beach Riding, Desert Trail Rides, Horse Stable',
    country: 'Egypt',
    socials: [
      { platform: 'instagram', handle: 'meamo_horse_stable', followers: 86, url: 'https://www.instagram.com/meamo_horse_stable/' },
      { platform: 'facebook', handle: 'Ameen.Mohamed.Ali', followers: 430, url: 'https://www.facebook.com/Ameen.Mohamed.Ali' }
    ]
  },
  {
    handle: 'tenutagiuliva',
    name: 'Tenuta Giuliva (Luxury Farm Vacation Rental)',
    category: 'Tourism & Retreats',
    disciplines: 'Agriturismo, Farm Vacation Rentals, Countryside Retreats',
    country: 'Italy',
    socials: [
      { platform: 'instagram', handle: 'tenutagiuliva', followers: 2055, url: 'https://www.instagram.com/tenutagiuliva/' },
      { platform: 'youtube', handle: 'tenutagiuliva', followers: 7, url: 'https://www.youtube.com/@tenutagiuliva' }
    ]
  },
  {
    handle: 'horseriding_hurghada',
    name: 'Horse Riding Hurghada',
    category: 'Tourism & Retreats',
    disciplines: 'Red Sea Horse Swimming, Beach & Desert Excursions',
    country: 'Egypt',
    phone: '+36306021581',
    socials: [
      { platform: 'instagram', handle: 'horseriding_hurghada', followers: 598, url: 'https://www.instagram.com/horseriding_hurghada/' },
      { platform: 'facebook', handle: 'horseridinghurghada', followers: 2757, url: 'https://www.facebook.com/horseridinghurghada' }
    ]
  },
  {
    handle: 'pferdetouren_in_agypten',
    name: 'Pferdetouren in Ägypten',
    category: 'Tourism & Retreats',
    disciplines: 'Desert Horse Treks, Swimming with Horses, Mountain Riding',
    country: 'Egypt',
    phone: '01551859728',
    socials: [
      { platform: 'instagram', handle: 'pferdetouren_in_agypten', followers: 1000, url: 'https://www.instagram.com/pferdetouren_in_agypten/' }
    ]
  },
  {
    handle: 'maneggiotankavillasimius',
    name: 'Maneggio Tanka Villasimius',
    category: 'Tourism & Retreats',
    disciplines: 'Coastal Horseback Tours, Beach Riding, Equestrian Excursions',
    country: 'Italy',
    phone: '+39 336815797',
    socials: [
      { platform: 'instagram', handle: 'maneggiotankavillasimius', followers: 1824, url: 'https://www.instagram.com/maneggiotankavillasimius/' }
    ]
  },
  {
    handle: 'ridetolive_egypt',
    name: 'Ride to Live Stables Hurghada (Okal & Ju)',
    category: 'Tourism & Retreats',
    disciplines: 'Desert & Mountain Treks, Red Sea Beach Rides, Equestrian Adventure',
    country: 'Egypt',
    socials: [
      { platform: 'instagram', handle: 'ridetolive_egypt', followers: 512, url: 'https://www.instagram.com/ridetolive_egypt/' }
    ]
  },
  {
    handle: 'meurreddus_sardegna_escursioni',
    name: 'Meurreddus Passeggiate a Cavallo in Sardegna',
    category: 'Tourism & Retreats',
    disciplines: 'Sardinia Beach Horse Trekking, Coastal Excursions, Guided Trail Rides',
    country: 'Italy',
    socials: [
      { platform: 'instagram', handle: 'meurreddus_sardegna_escursioni', followers: 19000, url: 'https://www.instagram.com/meurreddus_sardegna_escursioni/' },
      { platform: 'facebook', handle: 'Meurreddus', followers: 20382, url: 'https://www.facebook.com/Meurreddus' }
    ]
  },
  {
    handle: 'alessia2797',
    name: 'Alessia Iannoccari',
    category: 'Creator / Influencer',
    disciplines: 'Horsemanship, Equestrian Lifestyle, Trail Riding',
    country: 'Italy',
    socials: [
      { platform: 'instagram', handle: 'alessia2797', followers: 3572, url: 'https://www.instagram.com/alessia2797/' },
      { platform: 'tiktok', handle: 'alessia2797', followers: 5347, url: 'https://www.tiktok.com/@alessia2797' }
    ]
  },
  {
    handle: 'polinarinaldi',
    name: 'Polina Rinaldi Tarabrina',
    category: 'Tourism & Retreats',
    disciplines: 'Horse Riding Holidays, Equestrian Retreats, Italian Trail Getaways',
    country: 'Italy',
    socials: [
      { platform: 'instagram', handle: 'polinarinaldi', followers: 3288, url: 'https://www.instagram.com/polinarinaldi/' },
      { platform: 'tiktok', handle: 'polinarinaldi', followers: 67, url: 'https://www.tiktok.com/@polinarinaldi' }
    ]
  },
  {
    handle: 'by_polinarinaldi',
    name: 'Polina Rinaldi (Cinematography & Media)',
    category: 'Media, Photography & Publishing',
    disciplines: 'Equine Videography, Equestrian Storytelling, Video Editing',
    country: 'Italy',
    socials: [
      { platform: 'instagram', handle: 'by_polinarinaldi', followers: 838, url: 'https://www.instagram.com/by_polinarinaldi/' }
    ]
  },
  {
    handle: 'tequieropachamama',
    name: 'Veronica (Tequiero Pachamama)',
    category: 'Tourism & Retreats',
    disciplines: 'Beach Riding, Equestrian Travel, Morocco & Sardinia Riding',
    country: 'Italy',
    socials: [
      { platform: 'instagram', handle: 'tequieropachamama', followers: 13000, url: 'https://www.instagram.com/tequieropachamama/' }
    ]
  },
  {
    handle: 'ketti_horse',
    name: 'Katya (Ketti Horse)',
    category: 'Tourism & Retreats',
    disciplines: 'Mountain Horse Riding, Trail Lessons, Riding Excursions',
    country: 'Russia',
    phone: '+7 916 044 7248',
    socials: [
      { platform: 'instagram', handle: 'ketti_horse', followers: 16000, url: 'https://www.instagram.com/ketti_horse/' }
    ]
  },
  {
    handle: 'john.wayne.91',
    name: 'Giulio Giura (John Wayne)',
    category: 'Rodeo & Western Performance',
    disciplines: 'Western Riding, Horse Trekking, Equestrian Events',
    country: 'Italy',
    socials: [
      { platform: 'instagram', handle: 'john.wayne.91', followers: 2103, url: 'https://www.instagram.com/john.wayne.91/' }
    ]
  },
  {
    handle: 'd_kashenko_',
    name: 'Daria Kashenko',
    category: 'Creator / Influencer',
    disciplines: 'Equestrian Lifestyle, Horse Care, Riding Moments',
    country: 'Russia',
    socials: [
      { platform: 'instagram', handle: 'd_kashenko_', followers: 241, url: 'https://www.instagram.com/d_kashenko_/' }
    ]
  },
  {
    handle: 'worldride_expeditions',
    name: 'WorldRide Expeditions',
    category: 'Tourism & Retreats',
    disciplines: 'Cross-Country Horseback Expeditions, Mongolia & Central Asia Treks, Wilderness Horse Treks',
    country: 'Mongolia',
    socials: [
      { platform: 'instagram', handle: 'worldride_expeditions', followers: 1932, url: 'https://www.instagram.com/worldride_expeditions/' }
    ]
  },
  {
    handle: 'jaincie',
    name: 'Chantal J.K. (Jaincie)',
    category: 'Sporting & Competition',
    disciplines: 'Mounted Archery, Stunt Riding, Horseback Expedition Guide',
    country: 'France',
    socials: [
      { platform: 'instagram', handle: 'jaincie', followers: 2749, url: 'https://www.instagram.com/jaincie/' },
      { platform: 'tiktok', handle: 'jaincie', followers: 60, url: 'https://www.tiktok.com/@jaincie' },
      { platform: 'youtube', handle: 'jaincie', followers: 3, url: 'https://www.youtube.com/@jaincie' }
    ]
  },
  {
    handle: 'egyiptomi_kalandok',
    name: 'Egyiptomi Kalandok',
    category: 'Tourism & Retreats',
    disciplines: 'Egypt Horse Adventures, Red Sea Riding Excursions, Adventure Travel',
    country: 'Egypt',
    phone: '+36306021581',
    socials: [
      { platform: 'instagram', handle: 'egyiptomi_kalandok', followers: 716, url: 'https://www.instagram.com/egyiptomi_kalandok/' },
      { platform: 'tiktok', handle: 'egyiptomi_kalandok', followers: 3852, url: 'https://www.tiktok.com/@egyiptomi_kalandok' }
    ]
  },
  {
    handle: '_ambrapassioni_',
    name: 'Ambra (Horse Experience Roma)',
    category: 'Tourism & Retreats',
    disciplines: 'Rome & Lazio Guided Horse Treks, Countryside Trail Riding, Equestrian Experiences',
    country: 'Italy',
    socials: [
      { platform: 'instagram', handle: '_ambrapassioni_', followers: 8397, url: 'https://www.instagram.com/_ambrapassioni_/' },
      { platform: 'tiktok', handle: '_ambrapassioni_', followers: 3147, url: 'https://www.tiktok.com/@_ambrapassioni_' }
    ]
  },
  {
    handle: 'horseridingitaly',
    name: 'Horse Riding in Italy',
    category: 'Tourism & Retreats',
    disciplines: 'Italian Horseback Getaways, Wine & Trail Riding Holidays, Scenic Treks',
    country: 'Italy',
    socials: [
      { platform: 'instagram', handle: 'horseridingitaly', followers: 10000, url: 'https://www.instagram.com/horseridingitaly/' },
      { platform: 'facebook', handle: 'horseridingitaly', followers: 81, url: 'https://www.facebook.com/horseridingitaly' }
    ]
  },
  {
    handle: 'wildones.ride',
    name: 'Wild Ones Ride (Trekking a Cavallo)',
    category: 'Tourism & Retreats',
    disciplines: 'Wilderness Horse Trekking, Nature Trail Expeditions, Pack Horse Riding',
    country: 'Italy',
    socials: [
      { platform: 'instagram', handle: 'wildones.ride', followers: 7182, url: 'https://www.instagram.com/wildones.ride/' }
    ]
  },
  {
    handle: 'yalla_riding_hurghada',
    name: 'Mahmud Fox (Yalla Riding Hurghada)',
    category: 'Tourism & Retreats',
    disciplines: 'Desert Gallops, Red Sea Horse Swimming, Beach Riding Tours',
    country: 'Egypt',
    socials: [
      { platform: 'instagram', handle: 'yalla_riding_hurghada', followers: 17000, url: 'https://www.instagram.com/yalla_riding_hurghada/' },
      { platform: 'tiktok', handle: 'yalla_riding_hurghada', followers: 30900, url: 'https://www.tiktok.com/@yalla_riding_hurghada' }
    ]
  },
  {
    handle: 'vibes_horses',
    name: 'Horse Vibes',
    category: 'Creator / Influencer',
    disciplines: 'Equine Visuals, Barn Life, Riding Aesthetics',
    country: 'International',
    socials: [
      { platform: 'instagram', handle: 'vibes_horses', followers: 268, url: 'https://www.instagram.com/vibes_horses/' },
      { platform: 'tiktok', handle: 'vibes_horses', followers: 4, url: 'https://www.tiktok.com/@vibes_horses' },
      { platform: 'facebook', handle: 'Horse.vibes', followers: 89, url: 'https://www.facebook.com/Horse.vibes' }
    ]
  },
  {
    handle: 'lisalin_eq',
    name: 'Lisa Lin Equestrian',
    category: 'Sporting & Competition',
    disciplines: 'Dressage, Show Jumping, English Riding Training',
    country: 'International',
    socials: [
      { platform: 'instagram', handle: 'lisalin_eq', followers: 168, url: 'https://www.instagram.com/lisalin_eq/' }
    ]
  },
  {
    handle: 'diana.leisering',
    name: 'Diana Leisering',
    category: 'Media, Photography & Publishing',
    disciplines: 'Equestrian Content Creation, Filmmaking, Visual Media',
    country: 'Germany',
    socials: [
      { platform: 'instagram', handle: 'diana.leisering', followers: 6164, url: 'https://www.instagram.com/diana.leisering/' },
      { platform: 'tiktok', handle: 'diana.leisering', followers: 661, url: 'https://www.tiktok.com/@diana.leisering' },
      { platform: 'youtube', handle: 'diana.leisering', followers: 21, url: 'https://www.youtube.com/@diana.leisering' }
    ]
  },
  {
    handle: 'diana_horsemedia',
    name: 'Diana Horse Media',
    category: 'Media, Photography & Publishing',
    disciplines: 'Equine Photography, Video Production, Brand Storytelling',
    country: 'Germany',
    socials: [
      { platform: 'instagram', handle: 'diana_horsemedia', followers: 582, url: 'https://www.instagram.com/diana_horsemedia/' }
    ]
  },
  {
    handle: '0mar__askar',
    name: 'Omar Askar',
    category: 'Tourism & Retreats',
    disciplines: 'Hurghada Beach Riding, Desert Galloping, Guided Excursions',
    country: 'Egypt',
    socials: [
      { platform: 'instagram', handle: '0mar__askar', followers: 6327, url: 'https://www.instagram.com/0mar__askar/' }
    ]
  },
  {
    handle: 'royal_red_sea_rides',
    name: 'Royal Red Sea Rides',
    category: 'Tourism & Retreats',
    disciplines: 'Luxury Red Sea Horse Treks, Beach Sunset Rides, Desert Adventures',
    country: 'Egypt',
    socials: [
      { platform: 'instagram', handle: 'royal_red_sea_rides', followers: 1198, url: 'https://www.instagram.com/royal_red_sea_rides/' }
    ]
  },
  {
    handle: 'lana_boska',
    name: 'Svetlana (Lana Boska)',
    category: 'Training & Horsemanship',
    disciplines: 'Horsemanship, Liberty Riding, Trail Riding',
    country: 'International',
    socials: [
      { platform: 'instagram', handle: 'lana_boska', followers: 3680, url: 'https://www.instagram.com/lana_boska/' }
    ]
  },
  {
    handle: 'spirit_riders_',
    name: 'Spirit Riders',
    category: 'Tourism & Retreats',
    disciplines: 'Horseback Adventures, Trail Rides, Equestrian Community',
    country: 'International',
    socials: [
      { platform: 'instagram', handle: 'spirit_riders_', followers: 6683, url: 'https://www.instagram.com/spirit_riders_/' }
    ]
  },
  {
    handle: 'chriswaldhaus',
    name: 'Chris Waldhaus (Redskin Savage)',
    category: 'Rodeo & Western Performance',
    disciplines: 'Western Riding, Bareback Riding, Liberty, Trick Riding',
    country: 'Germany',
    socials: [
      { platform: 'instagram', handle: 'chriswaldhaus', followers: 10000, url: 'https://www.instagram.com/chriswaldhaus/' },
      { platform: 'tiktok', handle: 'chriswaldhaus', followers: 502, url: 'https://www.tiktok.com/@chriswaldhaus' }
    ]
  },
  {
    handle: 'mvr.joshua.tree',
    name: 'Mountain View Ranch Joshua Tree, LLC',
    category: 'Tourism & Retreats',
    disciplines: 'Guest Ranch, Desert Trail Rides, Equestrian Boarding',
    country: 'USA',
    socials: [
      { platform: 'instagram', handle: 'mvr.joshua.tree', followers: 798, url: 'https://www.instagram.com/mvr.joshua.tree/' },
      { platform: 'facebook', handle: 'mvr.joshua.tree', followers: 510, url: 'https://www.facebook.com/mvr.joshua.tree' }
    ]
  },
  {
    handle: 'arda_horses',
    name: 'Arda Horses (Agadir - Taghazout)',
    category: 'Tourism & Retreats',
    disciplines: 'Morocco Beach Riding, Taghazout Coast Treks, Sunset Trail Rides',
    country: 'Morocco',
    socials: [
      { platform: 'instagram', handle: 'arda_horses', followers: 2963, url: 'https://www.instagram.com/arda_horses/' }
    ]
  },
  {
    handle: 'aleksandracherubini',
    name: 'Aleksandra Cherubini',
    category: 'Creator / Influencer',
    disciplines: 'Equestrian Travel, Riding Aesthetics, Lifestyle',
    country: 'Italy',
    socials: [
      { platform: 'instagram', handle: 'aleksandracherubini', followers: 2271, url: 'https://www.instagram.com/aleksandracherubini/' }
    ]
  },
  {
    handle: 'jockey_manon',
    name: 'Manon (Jockey Manon)',
    category: 'Sporting & Competition',
    disciplines: 'Horse Racing, Thoroughbred Jockey, Gallop Training',
    country: 'France',
    socials: [
      { platform: 'instagram', handle: 'jockey_manon', followers: 1706, url: 'https://www.instagram.com/jockey_manon/' }
    ]
  },
  {
    handle: 'fulltiltjousting',
    name: 'Full Tilt Jousting',
    category: 'Sporting & Competition',
    disciplines: 'Historical Jousting, Solid-Lance Combat, Tournament Competition',
    country: 'International',
    socials: [
      { platform: 'instagram', handle: 'fulltiltjousting', followers: 559, url: 'https://www.instagram.com/fulltiltjousting/' }
    ]
  },
  {
    handle: 'zeyad.elbaz.50',
    name: 'Zeyad Elbaz',
    category: 'Media, Photography & Publishing',
    disciplines: 'Equine Videography, Adventure Travel Filmmaking, Ocean & Horse Visuals',
    country: 'Egypt',
    socials: [
      { platform: 'instagram', handle: 'zeyad.elbaz.50', followers: 605, url: 'https://www.instagram.com/zeyad.elbaz.50/' }
    ]
  },
  {
    handle: 'braveheartsriding',
    name: 'BraveHearts Therapeutic Riding & Educational Center',
    category: 'Charity, Rescue & Therapy',
    disciplines: 'Equine-Assisted Services, Veteran Therapy, Trail to Zero, Therapeutic Horsemanship',
    country: 'USA',
    socials: [
      { platform: 'instagram', handle: 'braveheartsriding', followers: 4992, url: 'https://www.instagram.com/braveheartsriding/' },
      { platform: 'tiktok', handle: 'braveheartsriding', followers: 583, url: 'https://www.tiktok.com/@braveheartsriding' },
      { platform: 'youtube', handle: 'braveheartsriding', followers: 3, url: 'https://www.youtube.com/@braveheartsriding' },
      { platform: 'facebook', handle: 'braveheartsriding', followers: 13411, url: 'https://www.facebook.com/braveheartsriding' }
    ]
  },
  {
    handle: 'natalia_kruglenya',
    name: 'Nataliya Kruglenya',
    category: 'Training & Horsemanship',
    disciplines: 'Riding Instructor, Show Jumping Coaching, Horsemanship Lessons',
    country: 'Russia',
    socials: [
      { platform: 'instagram', handle: 'natalia_kruglenya', followers: 1385, url: 'https://www.instagram.com/natalia_kruglenya/' }
    ]
  },
  {
    handle: 'zhanna_68_tmb',
    name: 'Zhanna Valeryevna',
    category: 'Training & Horsemanship',
    disciplines: 'Riding Instruction, Equine Neurology, Classical Horsemanship',
    country: 'Russia',
    socials: [
      { platform: 'instagram', handle: 'zhanna_68_tmb', followers: 312, url: 'https://www.instagram.com/zhanna_68_tmb/' }
    ]
  },
  {
    handle: 'equuslivesmatter',
    name: 'Historic Animal Equidae (Equus Lives Matter)',
    category: 'Charity, Rescue & Therapy',
    disciplines: 'Wild Horse Protection, Anti-Slaughter Advocacy, Mustang & Burro Welfare',
    country: 'USA',
    socials: [
      { platform: 'instagram', handle: 'equuslivesmatter', followers: 2625, url: 'https://www.instagram.com/equuslivesmatter/' }
    ]
  },
  {
    handle: 'q.equestrian.md',
    name: 'Qamar Altuğ (Q Equestrian)',
    category: 'Sporting & Competition',
    disciplines: 'Show Jumping, Equine Psychology, International Jumping',
    country: 'Turkey',
    socials: [
      { platform: 'instagram', handle: 'q.equestrian.md', followers: 1903, url: 'https://www.instagram.com/q.equestrian.md/' }
    ]
  },
  {
    handle: 'justflyawayoliwia',
    name: 'Oliwka (Travel & Thrill)',
    category: 'Tourism & Retreats',
    disciplines: 'Freedom Riding, Adventure Travel, International Horse Treks',
    country: 'Poland',
    socials: [
      { platform: 'instagram', handle: 'justflyawayoliwia', followers: 10000, url: 'https://www.instagram.com/justflyawayoliwia/' },
      { platform: 'tiktok', handle: 'justflyawayoliwia', followers: 10, url: 'https://www.tiktok.com/@justflyawayoliwia' }
    ]
  },
  {
    handle: 'abdo_saber_reiten',
    name: 'Abdö Saber',
    category: 'Tourism & Retreats',
    disciplines: 'Desert Horse Riding, Red Sea Beach Tours, Flying Dress Equestrian Photoshoots',
    country: 'Egypt',
    phone: '+436767786567',
    socials: [
      { platform: 'instagram', handle: 'abdo_saber_reiten', followers: 7601, url: 'https://www.instagram.com/abdo_saber_reiten/' }
    ]
  },
  {
    handle: 'justine.dgnt_',
    name: 'Justine Dagnot (Ju)',
    category: 'Tourism & Retreats',
    disciplines: 'Equestrian Tours, Red Sea Riding, Trail Coaching',
    country: 'Egypt',
    socials: [
      { platform: 'instagram', handle: 'justine.dgnt_', followers: 1412, url: 'https://www.instagram.com/justine.dgnt_/' }
    ]
  },
  {
    handle: 'sand_and_saddle_horse_riding',
    name: 'Sand & Saddle Essaouira',
    category: 'Tourism & Retreats',
    disciplines: 'Morocco Horse Riding Holidays, Beach Gallops, Custom Trail Treks',
    country: 'Morocco',
    phone: '+212637393806',
    socials: [
      { platform: 'instagram', handle: 'sand_and_saddle_horse_riding', followers: 1274, url: 'https://www.instagram.com/sand_and_saddle_horse_riding/' },
      { platform: 'facebook', handle: 'sandandsaddle', followers: 7, url: 'https://www.facebook.com/sandandsaddle' }
    ]
  },
  {
    handle: 'cavalcanti.d.abruzzo',
    name: 'I Cavalcanti d’Abruzzo',
    category: 'Tourism & Retreats',
    disciplines: 'Abruzzo Mountain Horse Trekking, Italian Ranch Experience, Pack Trail Rides',
    country: 'Italy',
    socials: [
      { platform: 'instagram', handle: 'cavalcanti.d.abruzzo', followers: 1959, url: 'https://www.instagram.com/cavalcanti.d.abruzzo/' }
    ]
  },
  {
    handle: 'retrosia',
    name: 'Magdalenka (Retrosia Fine Art)',
    category: 'Media, Photography & Publishing',
    disciplines: 'Fine Art Equine Photography, Emotional Equine Portraiture, Photo Art',
    country: 'Poland',
    socials: [
      { platform: 'instagram', handle: 'retrosia', followers: 1157, url: 'https://www.instagram.com/retrosia/' },
      { platform: 'tiktok', handle: 'retrosia', followers: 3, url: 'https://www.tiktok.com/@retrosia' },
      { platform: 'youtube', handle: 'retrosia', followers: 203, url: 'https://www.youtube.com/@retrosia' }
    ]
  },
  {
    handle: 'healthy_dori',
    name: 'Dori Na',
    category: 'Creator / Influencer',
    disciplines: 'Fitness, Equestrian Lifestyle, Horse Vlogging',
    country: 'International',
    socials: [
      { platform: 'instagram', handle: 'healthy_dori', followers: 302, url: 'https://www.instagram.com/healthy_dori/' },
      { platform: 'tiktok', handle: 'healthy_dori', followers: 12600, url: 'https://www.tiktok.com/@healthy_dori' }
    ]
  },
  {
    handle: 'leraamour',
    name: 'Valeri (Leraamour)',
    category: 'Creator / Influencer',
    disciplines: 'Equestrian Lifestyle, Riding Aesthetics, Barn Moments',
    country: 'International',
    socials: [
      { platform: 'instagram', handle: 'leraamour', followers: 2426, url: 'https://www.instagram.com/leraamour/' },
      { platform: 'tiktok', handle: 'leraamour', followers: 1483, url: 'https://www.tiktok.com/@leraamour' }
    ]
  },
  {
    handle: 'dustandreinstravel',
    name: 'Dust & Reins Horse Riding Holidays',
    category: 'Tourism & Retreats',
    disciplines: 'Curated Equestrian Holidays, Middle East & Central Asia Expeditions, Luxury Trail Riding',
    country: 'International',
    socials: [
      { platform: 'instagram', handle: 'dustandreinstravel', followers: 4430, url: 'https://www.instagram.com/dustandreinstravel/' },
      { platform: 'youtube', handle: 'dustandreins', followers: 74, url: 'https://www.youtube.com/@dustandreins' }
    ]
  },
  {
    handle: 'naturaepoesia',
    name: 'Giuseppe S. Damiano (Natura e Poesia)',
    category: 'Media, Photography & Publishing',
    disciplines: 'Fine Art Equine Photography, Wild Horses, Poetry & Visual Art',
    country: 'Italy',
    socials: [
      { platform: 'instagram', handle: 'naturaepoesia', followers: 74000, url: 'https://www.instagram.com/naturaepoesia/' },
      { platform: 'facebook', handle: 'naturaepoesia', followers: 542, url: 'https://www.facebook.com/naturaepoesia' }
    ]
  },
  {
    handle: 'sanclemhorses',
    name: 'San Clemente Circolo Ippico',
    category: 'Sporting & Competition',
    disciplines: 'FISE Show Jumping, Riding Academy, Agonismo Competition',
    country: 'Italy',
    socials: [
      { platform: 'instagram', handle: 'sanclemhorses', followers: 5597, url: 'https://www.instagram.com/sanclemhorses/' },
      { platform: 'tiktok', handle: 'sanclemhorses', followers: 5744, url: 'https://www.tiktok.com/@sanclemhorses' }
    ]
  },
  {
    handle: 'katya_prokatit_',
    name: 'Ekaterina Grishchenko (Katya Prokatit)',
    category: 'Training & Horsemanship',
    disciplines: 'Natural Horsemanship, Liberty Training, Scenic Trail Riding',
    country: 'Russia',
    socials: [
      { platform: 'instagram', handle: 'katya_prokatit_', followers: 1913, url: 'https://www.instagram.com/katya_prokatit_/' }
    ]
  },
  {
    handle: 'da_nie_la____',
    name: 'Daniela Schmid',
    category: 'Tourism & Retreats',
    disciplines: 'Hurghada Horse Adventures, Red Sea Beach Gallops, Equestrian Travel',
    country: 'Switzerland',
    socials: [
      { platform: 'instagram', handle: 'da_nie_la____', followers: 13000, url: 'https://www.instagram.com/da_nie_la____/' }
    ]
  },
  {
    handle: 'elherbawy_',
    name: 'Ahmed Elherbawy',
    category: 'Tourism & Retreats',
    disciplines: 'Hurghada Desert & Beach Horse Riding, Red Sea Excursions, Stunt Riding',
    country: 'Egypt',
    socials: [
      { platform: 'instagram', handle: 'elherbawy_', followers: 867, url: 'https://www.instagram.com/elherbawy_/' },
      { platform: 'tiktok', handle: 'elherbawy_', followers: 1504, url: 'https://www.tiktok.com/@elherbawy_' }
    ]
  },
  {
    handle: 'ninahorsegirl',
    name: 'Nina Horse Girl',
    category: 'Creator / Influencer',
    disciplines: 'Equestrian Lifestyle, Horse Care, Personal Riding Journey',
    country: 'International',
    socials: [
      { platform: 'instagram', handle: 'ninahorsegirl', followers: 592, url: 'https://www.instagram.com/ninahorsegirl/' },
      { platform: 'tiktok', handle: 'ninahorsegirl', followers: 15, url: 'https://www.tiktok.com/@ninahorsegirl' }
    ]
  },
  {
    handle: '_elisabethome_',
    name: 'Elisabetta Garro',
    category: 'Sporting & Competition',
    disciplines: 'Show Jumping, Beach Horse Riding, Equestrian Athletics',
    country: 'Italy',
    socials: [
      { platform: 'instagram', handle: '_elisabethome_', followers: 59000, url: 'https://www.instagram.com/_elisabethome_/' }
    ]
  },
  {
    handle: 'paolaa.ri',
    name: 'Paola Ricci',
    category: 'Sporting & Competition',
    disciplines: 'Show Jumping, English Riding, Italian Equestrian Lifestyle',
    country: 'Italy',
    socials: [
      { platform: 'instagram', handle: 'paolaa.ri', followers: 3478, url: 'https://www.instagram.com/paolaa.ri/' },
      { platform: 'tiktok', handle: 'paolaa.ri', followers: 1749, url: 'https://www.tiktok.com/@paolaa.ri' }
    ]
  },
  {
    handle: 'marti.farolfi',
    name: 'Martina Farolfi',
    category: 'Ranching & Working Equines',
    disciplines: 'Farm Equines, Country Horsemanship, Animal Welfare',
    country: 'Italy',
    socials: [
      { platform: 'instagram', handle: 'marti.farolfi', followers: 2568, url: 'https://www.instagram.com/marti.farolfi/' }
    ]
  },
  {
    handle: 'ftorkova.e',
    name: 'Eliška Ftorková',
    category: 'Sporting & Competition',
    disciplines: 'Dressage, Show Jumping, English Equestrian Sport',
    country: 'Czech Republic',
    socials: [
      { platform: 'instagram', handle: 'ftorkova.e', followers: 4320, url: 'https://www.instagram.com/ftorkova.e/' }
    ]
  },
  {
    handle: 'duaygu_',
    name: 'Duygu',
    category: 'Sporting & Competition',
    disciplines: 'Dressage Riding, Equine Training, Classical Riding Archive',
    country: 'Germany',
    socials: [
      { platform: 'instagram', handle: 'duaygu_', followers: 552, url: 'https://www.instagram.com/duaygu_/' }
    ]
  }
];

// Special handle for cascadetrails_jt: Entity 164
function updateCascadeTrails() {
  const entityId = 164;
  console.log(`\nUpdating existing Entity 164 (Cascade Trails Mustang Sanctuary)...`);
  
  // 1. Update notes to designate as regular collaborator
  db.prepare(`
    UPDATE entities SET
      funnel_notes = 'Regular content collaborator with StreamHorse. Previously submitted form application (Green: Contacted / Need 1st Call). Reach out to schedule call & update profile.',
      review_status = 'verified'
    WHERE id = ?
  `).run(entityId);

  // 2. Check if TikTok is present; if not, insert
  const existingTt = db.prepare('SELECT id FROM social_accounts WHERE entity_id = ? AND platform = ?').get(entityId, 'tiktok');
  if (!existingTt) {
    db.prepare(`
      INSERT INTO social_accounts (
        entity_id, platform, handle, sheet_handle, profile_url, current_followers, handle_source, follower_source, last_scraped_at, last_updated_at
      ) VALUES (?, 'tiktok', 'cascadetrails_jt', 'cascadetrails_jt', 'https://www.tiktok.com/@cascadetrails_jt', 1862, 'visual_review', 'scraped', datetime('now'), datetime('now'))
    `).run(entityId);
    console.log(`  Added TikTok account @cascadetrails_jt (1,862 followers) to Entity 164.`);
  }

  recalculateEntityFollowers(entityId);
}

function insertNewCreators() {
  const insertEntityStmt = db.prepare(`
    INSERT INTO entities (
      entity_type, name, email, phone, country,
      disciplines, sheet_disciplines, disciplines_source,
      category_tag, category_source,
      total_followers, monthly_impressions,
      partnership_status,
      funnel_color, funnel_status_text,
      had_first_call, sent_terms, agreed_terms, had_second_call, sent_requirements, confirmed_requirements, signed_exclusive,
      funnel_stage, funnel_stage_label, funnel_progress,
      funnel_notes, review_status,
      first_synced_at, last_synced_at, funnel_updated_at
    ) VALUES (
      'creator', ?, ?, ?, ?,
      ?, ?, 'visual_review',
      ?, 'visual_review',
      ?, 0,
      'collab_needs_application',
      'PURPLE', 'Regular collaborator - reach out to fill out application',
      0, 0, 0, 0, 0, 0, 0,
      'reach_out_application', 'Reach Out - Send Application', 10,
      'Regular content collaborator with StreamHorse Network. Has not formally applied yet. Reach out to have them fill out application.',
      'verified',
      datetime('now'), datetime('now'), datetime('now')
    )
  `);

  const insertSocialStmt = db.prepare(`
    INSERT INTO social_accounts (
      entity_id, platform, handle, sheet_handle, profile_url, current_followers, handle_source, follower_source, last_scraped_at, last_updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'visual_review', 'scraped', datetime('now'), datetime('now'))
  `);

  let addedCount = 0;
  for (const c of creators) {
    const totalFollowers = c.socials.reduce((sum, s) => sum + (s.followers || 0), 0);

    const res = insertEntityStmt.run(
      c.name,
      c.email || null,
      c.phone || null,
      c.country || null,
      c.disciplines,
      c.disciplines,
      c.category,
      totalFollowers
    );

    const entityId = res.lastInsertRowid;
    addedCount++;

    for (const s of c.socials) {
      insertSocialStmt.run(
        entityId,
        s.platform,
        s.handle,
        s.handle,
        s.url,
        s.followers || 0
      );
    }

    recalculateEntityFollowers(entityId);
    console.log(`[${addedCount}/${creators.length}] Inserted [ID ${entityId}] ${c.name} (${c.category}) - ${c.socials.length} socials, ${totalFollowers.toLocaleString()} total followers.`);
  }

  console.log(`\nSuccessfully inserted ${addedCount} new creators into database!`);
}

function run() {
  console.log(`=== Processing 65 Regular Content Collaborators ===`);
  updateCascadeTrails();
  insertNewCreators();

  const totalCreators = db.prepare("SELECT COUNT(*) as c FROM entities WHERE entity_type = 'creator'").get().c;
  const reachOutCount = db.prepare("SELECT COUNT(*) as c FROM entities WHERE funnel_stage = 'reach_out_application'").get().c;
  console.log(`\nCurrent Database Status:`);
  console.log(`  Total Creators in Cohort: ${totalCreators}`);
  console.log(`  Reach Out - Send Application Stage: ${reachOutCount}`);
}

run();
