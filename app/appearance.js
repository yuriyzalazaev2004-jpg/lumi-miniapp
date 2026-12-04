export const tones = {
  iris:['Лаванда','#bdabff','#654adc','#4d32ac'],
  blue:['Лёд','#99c5ff','#275bbd','#184da8'],
  aqua:['Мята','#86e5ce','#087464','#086459'],
  rose:['Розовый','#ffadd0','#a83267','#952d5d'],
  peach:['Персик','#ffbc9b','#9c492c','#8d3c21'],
  lime:['Фисташка','#b9df92','#48751f','#396417'],
};
export const palettes = { graphite:'Графит', mocha:'Мокко', frappe:'Фраппе', latte:'Латте' };
export const defaults = { palette:'graphite', primary:'iris', secondary:'aqua' };
export function appearance(value) {
  return Object.fromEntries(Object.entries({palette:palettes,primary:tones,secondary:tones})
    .map(([k,options])=>[k,Object.prototype.hasOwnProperty.call(options,value?.[k])?value[k]:defaults[k]]));
}
