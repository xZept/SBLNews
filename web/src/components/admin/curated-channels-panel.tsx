"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  Pencil,
  Plus,
  X,
} from "@/components/ui/pixel-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  createCuratedChannelAction,
  updateCuratedChannelAction,
} from "@/lib/actions/moderation";
import type { AdminCuratedChannel } from "@/lib/queries/projections";

interface CuratedChannelsPanelProps {
  initialChannels: AdminCuratedChannel[];
}

function sortChannelsByName(
  list: AdminCuratedChannel[]
): AdminCuratedChannel[] {
  return [...list].sort((a, b) => a.display_name.localeCompare(b.display_name));
}

export function CuratedChannelsPanel({
  initialChannels,
}: CuratedChannelsPanelProps) {
  const router = useRouter();
  const [channels, setChannels] = useState<AdminCuratedChannel[]>(() =>
    sortChannelsByName(initialChannels)
  );
  const [channelId, setChannelId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [handle, setHandle] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [createFieldErrors, setCreateFieldErrors] = useState<
    Record<string, string>
  >({});

  const [editingChannelId, setEditingChannelId] = useState<string | null>(null);
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editHandle, setEditHandle] = useState("");
  const [editFieldErrors, setEditFieldErrors] = useState<
    Record<string, string>
  >({});

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeActionId, setActiveActionId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setChannels(sortChannelsByName(initialChannels));
  }, [initialChannels]);

  function handleAddChannel(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatusMessage(null);
    setErrorMessage(null);
    setCreateFieldErrors({});
    setActiveActionId("create");

    startTransition(async () => {
      const result = await createCuratedChannelAction({
        channelId: channelId.trim(),
        displayName: displayName.trim(),
        handle: handle.trim(),
        isActive,
      });
      setActiveActionId(null);

      if (!result.ok) {
        setErrorMessage(result.error);
        if (result.fieldErrors) {
          setCreateFieldErrors(result.fieldErrors);
        }
        return;
      }

      setChannels((prev) =>
        sortChannelsByName([
          ...prev.filter((c) => c.channel_id !== result.channel.channel_id),
          result.channel,
        ])
      );
      setChannelId("");
      setDisplayName("");
      setHandle("");
      setIsActive(true);
      setStatusMessage(result.message);
      router.refresh();
    });
  }

  function startEditing(channel: AdminCuratedChannel) {
    setEditingChannelId(channel.channel_id);
    setEditDisplayName(channel.display_name);
    setEditHandle(channel.handle);
    setEditFieldErrors({});
    setStatusMessage(null);
    setErrorMessage(null);
  }

  function cancelEditing() {
    setEditingChannelId(null);
    setEditDisplayName("");
    setEditHandle("");
    setEditFieldErrors({});
  }

  function handleSaveEdit(
    event: React.FormEvent<HTMLFormElement>,
    channel: AdminCuratedChannel
  ) {
    event.preventDefault();
    setStatusMessage(null);
    setErrorMessage(null);
    setEditFieldErrors({});
    setActiveActionId(`edit:${channel.channel_id}`);

    const trimmedHandle = editHandle.trim();

    startTransition(async () => {
      const result = await updateCuratedChannelAction({
        channelId: channel.channel_id,
        displayName: editDisplayName.trim(),
        handle: trimmedHandle ? trimmedHandle : undefined,
      });
      setActiveActionId(null);

      if (!result.ok) {
        setErrorMessage(result.error);
        if (result.fieldErrors) {
          setEditFieldErrors(result.fieldErrors);
        }
        return;
      }

      setChannels((prev) =>
        sortChannelsByName(
          prev.map((c) =>
            c.channel_id === result.channel.channel_id ? result.channel : c
          )
        )
      );
      cancelEditing();
      setStatusMessage(result.message);
      router.refresh();
    });
  }

  function handleToggleActive(channel: AdminCuratedChannel) {
    setStatusMessage(null);
    setErrorMessage(null);
    setActiveActionId(`toggle:${channel.channel_id}`);

    startTransition(async () => {
      const result = await updateCuratedChannelAction({
        channelId: channel.channel_id,
        displayName: channel.display_name,
        isActive: !channel.is_active,
      });
      setActiveActionId(null);

      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      setChannels((prev) =>
        sortChannelsByName(
          prev.map((c) =>
            c.channel_id === result.channel.channel_id ? result.channel : c
          )
        )
      );
      setStatusMessage(result.message);
      router.refresh();
    });
  }

  const busyCreate = isPending && activeActionId === "create";

  return (
    <div className="space-y-4">
      <Card variant="dialog" className="p-4 sm:p-5">
        <form onSubmit={handleAddChannel} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-mono text-xs font-semibold uppercase text-ink">
              Add Curated Channel
            </h3>
            <span className="font-mono text-[11px] text-muted">
              Syncs curated_channels &amp; creators
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label
                htmlFor="curated-channel-id"
                className="block font-mono text-[11px] font-semibold uppercase text-muted"
              >
                Channel ID (UC...)
              </label>
              <Input
                id="curated-channel-id"
                type="text"
                required
                value={channelId}
                onChange={(e) => setChannelId(e.target.value)}
                placeholder="UCxxxxxxxxxxxxxxxxxxxxxx"
                disabled={isPending}
              />
              {createFieldErrors.channelId && (
                <p className="inline-block rounded-sm border border-accent-ink bg-badge-abstract px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-ink">
                  {createFieldErrors.channelId}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <label
                htmlFor="curated-display-name"
                className="block font-mono text-[11px] font-semibold uppercase text-muted"
              >
                Display Name
              </label>
              <Input
                id="curated-display-name"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Jeff Nippard"
                disabled={isPending}
              />
              {createFieldErrors.displayName && (
                <p className="inline-block rounded-sm border border-accent-ink bg-badge-abstract px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-ink">
                  {createFieldErrors.displayName}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <label
                htmlFor="curated-handle"
                className="block font-mono text-[11px] font-semibold uppercase text-muted"
              >
                @handle
              </label>
              <Input
                id="curated-handle"
                type="text"
                required
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="@JeffNippard"
                disabled={isPending}
              />
              {createFieldErrors.handle && (
                <p className="inline-block rounded-sm border border-accent-ink bg-badge-abstract px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-ink">
                  {createFieldErrors.handle}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 font-mono text-xs font-semibold text-ink">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                disabled={isPending}
                className="h-4 w-4 cursor-pointer rounded-none border-2 border-border accent-accent"
              />
              <span>Active in ingestion pipeline</span>
            </label>

            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={busyCreate || isPending}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{busyCreate ? "Adding..." : "Add Channel"}</span>
            </Button>
          </div>
        </form>
      </Card>

      {statusMessage && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-md border-2 border-accent-ink bg-badge-fulltext px-4 py-2 font-mono text-xs font-semibold text-accent-ink shadow-control"
        >
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border-2 border-accent-ink bg-badge-abstract px-4 py-2 font-mono text-xs font-semibold text-accent-ink shadow-control"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-divider pb-2">
          <p className="font-mono text-xs font-semibold uppercase text-muted">
            Registered Channels ({channels.length})
          </p>
          <span className="font-mono text-[11px] text-muted">
            {channels.filter((c) => c.is_active).length} active
          </span>
        </div>

        {channels.length === 0 ? (
          <p className="py-4 text-center font-mono text-xs text-muted">
            No curated channels registered yet.
          </p>
        ) : (
          <ul className="divide-y divide-divider">
            {channels.map((channel) => {
              const isEditing = editingChannelId === channel.channel_id;
              const isToggling =
                isPending && activeActionId === `toggle:${channel.channel_id}`;
              const isSavingEdit =
                isPending && activeActionId === `edit:${channel.channel_id}`;

              return (
                <li key={channel.channel_id} className="py-3">
                  {isEditing ? (
                    <form
                      onSubmit={(e) => handleSaveEdit(e, channel)}
                      className="space-y-3 rounded-sm border border-border bg-canvas p-3"
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <label
                            htmlFor={`edit-name-${channel.channel_id}`}
                            className="block font-mono text-[11px] font-semibold uppercase text-muted"
                          >
                            Display Name
                          </label>
                          <Input
                            id={`edit-name-${channel.channel_id}`}
                            type="text"
                            required
                            value={editDisplayName}
                            onChange={(e) => setEditDisplayName(e.target.value)}
                            disabled={isPending}
                          />
                          {editFieldErrors.displayName && (
                            <p className="inline-block rounded-sm border border-accent-ink bg-badge-abstract px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-ink">
                              {editFieldErrors.displayName}
                            </p>
                          )}
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor={`edit-handle-${channel.channel_id}`}
                            className="block font-mono text-[11px] font-semibold uppercase text-muted"
                          >
                            @handle (optional)
                          </label>
                          <Input
                            id={`edit-handle-${channel.channel_id}`}
                            type="text"
                            value={editHandle}
                            onChange={(e) => setEditHandle(e.target.value)}
                            placeholder="@Handle"
                            disabled={isPending}
                          />
                          {editFieldErrors.handle && (
                            <p className="inline-block rounded-sm border border-accent-ink bg-badge-abstract px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-ink">
                              {editFieldErrors.handle}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <code className="font-mono text-[11px] text-muted">
                          {channel.channel_id}
                        </code>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={isPending}
                            onClick={cancelEditing}
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Cancel</span>
                          </Button>
                          <Button
                            type="submit"
                            variant="primary"
                            size="sm"
                            disabled={isPending}
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>{isSavingEdit ? "Saving..." : "Save"}</span>
                          </Button>
                        </div>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-sm font-bold text-ink">
                            {channel.display_name}
                          </span>
                          <Badge
                            variant={channel.is_synced ? "fulltext" : "trained"}
                          >
                            {channel.is_synced ? "Synced" : "Needs Sync"}
                          </Badge>
                          <Badge
                            variant={channel.is_active ? "rct" : "muted"}
                          >
                            {channel.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted">
                          <code>{channel.channel_id}</code>
                          {channel.handle && (
                            <>
                              <span aria-hidden="true">•</span>
                              <span>{channel.handle}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={isPending}
                          onClick={() => startEditing(channel)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          type="button"
                          variant={channel.is_active ? "warning" : "primary"}
                          size="sm"
                          disabled={isPending}
                          onClick={() => handleToggleActive(channel)}
                        >
                          {isToggling
                            ? "Updating..."
                            : channel.is_active
                              ? "Deactivate"
                              : "Activate"}
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
