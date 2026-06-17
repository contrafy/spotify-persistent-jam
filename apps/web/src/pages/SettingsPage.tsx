import { useState, useEffect } from "react"
import { api } from "../lib/api.ts"
import type { MeResponse } from "../lib/api.ts"
import type { Tenant, Account, Device } from "@jam/shared"

type Props = {
  user: MeResponse
  onBack: () => void
}

export function SettingsPage({ user, onBack }: Props) {
  const [tenant, setTenant] = useState<Tenant | null>(null)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [devices, setDevices] = useState<Device[]>([])
  const [loadingDevices, setLoadingDevices] = useState(false)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([api.tenant.get(), api.tenant.accounts()]).then(([t, a]) => {
      setTenant(t)
      setAccounts(a)
    })
  }, [])

  const refreshDevices = async () => {
    setLoadingDevices(true)
    try {
      const devs = await api.devices.list()
      setDevices(devs)
    } catch (e) {
      setStatus("Failed to load devices — ensure a host account is selected and Spotify is open")
    } finally {
      setLoadingDevices(false)
    }
  }

  const save = async (patch: Parameters<typeof api.tenant.update>[0]) => {
    setSaving(true)
    try {
      const updated = await api.tenant.update(patch)
      setTenant(updated)
      setStatus("Saved")
      setTimeout(() => setStatus(null), 2000)
    } catch {
      setStatus("Save failed")
    } finally {
      setSaving(false)
    }
  }

  const selectDevice = async (device: Device) => {
    setSaving(true)
    try {
      await api.devices.select({ deviceId: device.id, deviceName: device.name })
      const updated = await api.tenant.get()
      setTenant(updated)
      setStatus("Device selected")
      setTimeout(() => setStatus(null), 2000)
    } catch {
      setStatus("Failed to select device")
    } finally {
      setSaving(false)
    }
  }

  const updateAccount = async (accountId: string, patch: Parameters<typeof api.tenant.updateAccount>[1]) => {
    try {
      await api.tenant.updateAccount(accountId, patch)
      const updated = await api.tenant.accounts()
      setAccounts(updated)
    } catch (e) {
      console.error(e)
    }
  }

  if (!tenant) {
    return (
      <div className="min-h-screen bg-spotify-dark flex items-center justify-center text-spotify-text">
        Loading...
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-spotify-dark">
      <header className="bg-spotify-black border-b border-spotify-gray sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <button onClick={onBack} className="text-spotify-text hover:text-white">
            ← Back
          </button>
          <h1 className="font-bold text-white">Settings</h1>
          {status && (
            <span className="ml-auto text-sm text-spotify-green">{status}</span>
          )}
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-8">

        {/* Tenant */}
        <section>
          <h2 className="text-xs font-bold text-spotify-text uppercase tracking-wider mb-3">
            Session
          </h2>
          <div className="bg-spotify-gray rounded-lg p-4 space-y-4">
            <div>
              <label className="text-xs text-spotify-text block mb-1">Session Name</label>
              <input
                type="text"
                defaultValue={tenant.name}
                onBlur={(e) => {
                  if (e.target.value !== tenant.name) save({ name: e.target.value })
                }}
                className="bg-spotify-black border border-spotify-lightgray rounded px-3 py-1.5 text-sm text-white w-full focus:outline-none focus:border-white"
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Persistent Playback</p>
                <p className="text-xs text-spotify-text">
                  Keep the reconciler running to maintain playback
                </p>
              </div>
              <button
                onClick={() => save({ desiredPlaybackEnabled: !tenant.desiredPlaybackEnabled })}
                disabled={saving}
                className={`relative w-12 h-6 rounded-full transition-colors ${
                  tenant.desiredPlaybackEnabled ? "bg-spotify-green" : "bg-spotify-lightgray"
                }`}
              >
                <span
                  className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${
                    tenant.desiredPlaybackEnabled ? "left-7" : "left-1"
                  }`}
                />
              </button>
            </div>

            <div>
              <p className="text-sm font-medium mb-1">Queue Policy</p>
              <select
                value={tenant.queuePolicy}
                onChange={(e) =>
                  save({ queuePolicy: e.target.value as "anyone_can_add" | "host_only" })
                }
                className="bg-spotify-black border border-spotify-lightgray rounded px-3 py-1.5 text-sm text-white focus:outline-none"
              >
                <option value="anyone_can_add">Anyone can add</option>
                <option value="host_only">Host only</option>
              </select>
            </div>
          </div>
        </section>

        {/* Host Account */}
        <section>
          <h2 className="text-xs font-bold text-spotify-text uppercase tracking-wider mb-3">
            Accounts
          </h2>
          <div className="bg-spotify-gray rounded-lg divide-y divide-spotify-lightgray">
            {accounts.map((account) => (
              <div key={account.id} className="p-4 flex items-center gap-3">
                {account.imageUrl && (
                  <img src={account.imageUrl} alt="" className="w-9 h-9 rounded-full flex-shrink-0" />
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">
                    {account.displayName}
                    {account.id === user.id && (
                      <span className="ml-2 text-xs text-spotify-text">(you)</span>
                    )}
                  </p>
                  <p className="text-xs text-spotify-text truncate">{account.email}</p>
                  {account.isPremiumKnown && (
                    <p className="text-xs text-spotify-green">Spotify Premium</p>
                  )}
                </div>

                <div className="flex items-center gap-3 flex-shrink-0">
                  <label className="flex items-center gap-1.5 text-xs text-spotify-text cursor-pointer">
                    <input
                      type="checkbox"
                      checked={account.isHostEligible}
                      onChange={(e) =>
                        updateAccount(account.id, { isHostEligible: e.target.checked })
                      }
                      className="accent-spotify-green"
                    />
                    Host eligible
                  </label>

                  <button
                    onClick={() => save({ activeHostAccountId: account.id })}
                    disabled={saving || tenant.activeHostAccountId === account.id}
                    className={`text-xs px-3 py-1 rounded-full font-bold transition-colors ${
                      tenant.activeHostAccountId === account.id
                        ? "bg-spotify-green text-black"
                        : "bg-spotify-lightgray text-white hover:bg-white hover:text-black"
                    }`}
                  >
                    {tenant.activeHostAccountId === account.id ? "Active Host" : "Set as Host"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Playback Device */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-bold text-spotify-text uppercase tracking-wider">
              Playback Device
            </h2>
            <button
              onClick={refreshDevices}
              disabled={loadingDevices}
              className="text-xs text-spotify-green hover:underline disabled:opacity-50"
            >
              {loadingDevices ? "Loading..." : "Refresh devices"}
            </button>
          </div>

          {tenant.preferredDeviceId && (
            <div className="mb-3 text-sm text-spotify-text">
              Current: <span className="text-white">{tenant.preferredDeviceName}</span>
            </div>
          )}

          <div className="bg-spotify-gray rounded-lg divide-y divide-spotify-lightgray">
            {devices.length === 0 ? (
              <p className="p-4 text-sm text-spotify-text">
                No devices found. Open Spotify on a device, then click &quot;Refresh devices&quot;.
              </p>
            ) : (
              devices.map((device) => (
                <div key={device.id} className="p-4 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium">
                      {device.name}
                      {device.isActive && (
                        <span className="ml-2 text-xs text-spotify-green">Active</span>
                      )}
                    </p>
                    <p className="text-xs text-spotify-text">{device.type}</p>
                  </div>
                  <button
                    onClick={() => selectDevice(device)}
                    disabled={saving || tenant.preferredDeviceId === device.id}
                    className={`text-xs px-3 py-1 rounded-full font-bold transition-colors ${
                      tenant.preferredDeviceId === device.id
                        ? "bg-spotify-green text-black"
                        : "bg-spotify-lightgray text-white hover:bg-white hover:text-black"
                    }`}
                  >
                    {tenant.preferredDeviceId === device.id ? "Selected" : "Select"}
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  )
}
