import { openDB } from 'idb'

// Native IndexedDB versions are ten times the original Dexie schema versions.
// Keep both the names and the physical versions for upgrades in either direction.
export function deviceDatabase(name, version, upgrade) {
  let opening
  return () => {
    if (!opening) {
      let migrationError
      opening = openDB(name, version, {
        async upgrade(db, from, to, tx) {
          try {
            await upgrade(db, from, tx)
          } catch (error) {
            migrationError = error
            abort(tx)
          }
          await tx.done.catch((error) => {
            migrationError ||= error
          })
        },
        blocking(old, next, event) {
          event.target.close()
          opening = null
        },
        terminated() {
          opening = null
        },
      }).catch((error) => {
        opening = null
        throw migrationError || error
      })
    }
    return opening
  }
}

// Rejecting the callback must roll back earlier writes, even for a plain JS error.
// Resolve only once the browser committed all object stores.
function abort(tx) {
  try {
    tx.abort()
  } catch (error) {
    if (error.name !== 'InvalidStateError') throw error
  }
}

export async function transaction(db, stores, mode, work) {
  const tx = db.transaction(stores, mode)
  try {
    const [value] = await Promise.all([Promise.resolve().then(() => work(tx)), tx.done])
    return value
  } catch (error) {
    abort(tx)
    throw error
  }
}

export async function removeByIndex(store, index, key) {
  const keys = await store.index(index).getAllKeys(key)
  await Promise.all(keys.map((id) => store.delete(id)))
}
