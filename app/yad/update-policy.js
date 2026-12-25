// Yad does not update itself.
//
// The check reads MohamedHasan211/yad's releases now, not saadkamal/opensky's:
// taking one of those would replace Yad with Opensky, and the person would lose
// this copy without ever asking for it. Even from its own releases, Yad does
// not install anything by itself — it is updated by running its installer line
// again, which keeps its settings.
//
// This is a file of its own so that a test can hold it in place, and so that
// nothing in the update code has to guess who it belongs to.
module.exports = { selfUpdate: false };
