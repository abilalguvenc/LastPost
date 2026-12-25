// The raiders: they are built in people.mjs, on the same rig and with the same movements, and only saved into a file of their own.
//   node models/raiders.mjs [folder]      makes raiders.json
process.env.SET = 'raiders';
await import('./people.mjs');
