const dateien = [
    "integrating-chatgpt-api/desktop/main.js",
    "integrating-chatgpt-api/desktop/preload.js",
    "integrating-chatgpt-api/public/sw.js"
];

dateien.forEach(async (datei) => {
    try {
        await import(`./${datei}`);
    } catch (error) {
        console.error('Fehler beim Importieren der Datei:', datei, error+error.stack);
    }
});