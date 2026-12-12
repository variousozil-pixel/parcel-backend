// utils/locations.js
// The fixed list of places we deliver to. Senders pick from dropdowns built
// from this list (GET /api/v1/locations), and the server rejects any other
// place, so the pricing zones (same city / nearby / far) always work.

const LOCATIONS = {
    Cairo: ['Nasr City', 'Heliopolis', 'Maadi', 'New Cairo', 'Downtown', 'Shubra'],
    Giza: ['Dokki', 'Mohandessin', 'Haram', '6th of October', 'Sheikh Zayed'],
    Alexandria: ['Smouha', 'Sidi Gaber', 'Miami', 'Agami', 'Downtown Alexandria'],
    Qalyubia: ['Banha', 'Shubra El Kheima', 'Obour'],
    Dakahlia: ['Mansoura', 'Talkha', 'Mit Ghamr'],
    Sharqia: ['Zagazig', '10th of Ramadan', 'Belbeis'],
    Gharbia: ['Tanta', 'El Mahalla El Kubra'],
    Ismailia: ['Ismailia City', 'Fayed'],
    'Port Said': ['Port Said City', 'Port Fouad'],
    Suez: ['Suez City', 'Ain Sokhna']
};

// true only if the governorate is on the list AND the city belongs to it
const isValidLocation = (governorate, city) =>
    Object.prototype.hasOwnProperty.call(LOCATIONS, governorate) &&
    LOCATIONS[governorate].includes(city);

module.exports = { LOCATIONS, isValidLocation };
