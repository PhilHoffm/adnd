

/**
 * 
 * Wrapper to handle the async roll changes until it's done? Coming in x.80
 * 
 */
async function roller(formula, data) {
    let rolled = undefined;

    let promise = new Promise(function (resolve, reject) {
        resolve(await new Roll(formula, data).roll({ async: true }));
    });

    promise.then(
        roll => {
            rolled = roll;
        }
    );

    return rolled;
}
