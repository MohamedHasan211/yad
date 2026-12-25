// Yad does not update itself from Opensky's releases.
//
// Opensky checks saadkamal/opensky and installs what it finds. Yad is a fork:
// taking that update would replace it with Opensky, and the person would lose
// this copy without ever asking for it. Yad is updated by running its installer
// line again, which keeps its settings.
//
// This is a file of its own so that a test can hold it in place, and so that
// nothing in the update code has to guess who it belongs to.
module.exports = { selfUpdate: false };
