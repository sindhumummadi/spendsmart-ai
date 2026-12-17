import React from "react";
import { AlertTriangle, Bell, Check, Info, PiggyBank, ShieldAlert } from "lucide-react";
import { AppNotification } from "../../types/finance";

interface NotificationsPanelProps {
  notifications: AppNotification[];
  dismissedIds: string[];
  onDismiss: (id: string) => void;
  onRestoreAll: () => void;
}

export const NotificationsPanel: React.FC<NotificationsPanelProps> = ({
  notifications,
  dismissedIds,
  onDismiss,
  onRestoreAll,
}) => {
  const visible = notifications.filter((n) => !dismissedIds.includes(n.id));

  const renderIcon = (type: AppNotification["type"]) => {
    switch (type) {
      case "danger":
        return <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />;
      case "warning":
        return <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />;
      case "goal":
        return <PiggyBank className="w-5 h-5 text-violet-600 shrink-0" />;
      default:
        return <Info className="w-5 h-5 text-slate-600 shrink-0" />;
    }
  };

  const renderTypeLabel = (type: AppNotification["type"]) => {
    switch (type) {
      case "danger":
        return "Overspending Alert";
      case "warning":
        return "Budget Limit Warning";
      case "goal":
        return "Savings Goal Reminder";
      default:
        return "Monthly Summary";
    }
  };

  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-slate-900 text-lg">
            Financial Alerts &amp; Notifications
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Automatic budget limit alerts, overspending warnings, monthly summaries, and goal
            reminders.
          </p>
        </div>

        {dismissedIds.length > 0 && (
          <button
            type="button"
            onClick={onRestoreAll}
            className="text-xs font-semibold text-violet-700 hover:text-violet-900 whitespace-nowrap"
          >
            Restore Dismissed ({dismissedIds.length})
          </button>
        )}
      </div>

      {visible.length > 0 ? (
        <div className="divide-y divide-slate-100">
          {visible.map((item) => (
            <div key={item.id} className="py-4 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="mt-0.5">{renderIcon(item.type)}</div>
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 mb-0.5">
                    <span className="font-semibold text-slate-700">
                      {renderTypeLabel(item.type)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.timestampLabel}</span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                  <p className="text-sm text-slate-600 mt-0.5 leading-relaxed">{item.message}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onDismiss(item.id)}
                title="Mark as read"
                aria-label={`Dismiss ${item.title}`}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
              >
                <Check className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="py-14 text-center">
          <Bell className="w-9 h-9 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-800">All caught up</p>
          <p className="text-xs text-slate-500 mt-1">
            No unread budget warnings or goal reminders right now.
          </p>
        </div>
      )}
    </div>
  );
};
