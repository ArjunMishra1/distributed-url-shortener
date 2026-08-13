const { encode, decode } = require('./src/utils/base62');

console.log(encode(0));      // should be 'A'
console.log(encode(61));     // should be '9' (last char in alphabet)
console.log(encode(62));     // should be 'BA' (rolls over, like 10 in binary)
console.log(decode('DNH'));  // should decode back to some number
console.log(decode(encode(999999)) === 999999); // should print true