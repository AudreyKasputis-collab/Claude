#!/usr/bin/env node
// Génère un mockup ordinateur + téléphone à partir d'un site ou de deux captures.
//
//   node render.js --url http://wordpress26-11.projets-ebach.com/
//   node render.js --desktop ordi.png --mobile tel.png
//   options : --out mockup.png  --scale 2  --transparent
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

function parseArgs(argv) {
  const args = { out: 'mockup.png', scale: 2, transparent: false };
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i].replace(/^--/, '');
    if (key === 'transparent') args.transparent = true;
    else args[key] = argv[++i];
  }
  args.scale = Number(args.scale);
  return args;
}

async function capture(browser, url, outDir) {
  const shots = {};
  const configs = {
    desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
    mobile: {
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      userAgent: devices['iPhone 13'].userAgent,
    },
  };
  for (const [name, options] of Object.entries(configs)) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForTimeout(1500); // laisse finir les animations d'entrée
    shots[name] = path.join(outDir, `capture-${name}.png`);
    await page.screenshot({ path: shots[name] });
    await context.close();
    console.log(`Capture ${name} : ${shots[name]}`);
  }
  return shots;
}

function toDataUrl(file) {
  const ext = path.extname(file).slice(1).toLowerCase().replace('jpg', 'jpeg');
  return `data:image/${ext};base64,${fs.readFileSync(file).toString('base64')}`;
}

(async () => {
  const args = parseArgs(process.argv.slice(2));
  const outDir = path.dirname(path.resolve(args.out));
  const browser = await chromium.launch();
  try {
    let { desktop, mobile } = args;
    if (args.url) ({ desktop, mobile } = await capture(browser, args.url, outDir));

    const page = await browser.newPage({ deviceScaleFactor: args.scale });
    await page.goto('file://' + path.join(__dirname, 'mockup.html'));
    await page.evaluate(({ desktop, mobile, transparent }) => {
      if (desktop) { document.getElementById('desktop').src = desktop; document.body.classList.add('has-desktop'); }
      if (mobile) { document.getElementById('mobile').src = mobile; document.body.classList.add('has-mobile'); }
      if (transparent) document.body.classList.add('transparent');
      return Promise.all([...document.images].filter(i => i.src).map(i => i.decode()));
    }, {
      desktop: desktop && toDataUrl(desktop),
      mobile: mobile && toDataUrl(mobile),
      transparent: args.transparent,
    });
    await page.locator('#stage').screenshot({ path: args.out, omitBackground: args.transparent });
    console.log(`Mockup : ${path.resolve(args.out)}`);
  } finally {
    await browser.close();
  }
})();
