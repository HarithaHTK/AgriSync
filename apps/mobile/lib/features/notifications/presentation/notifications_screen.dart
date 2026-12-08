import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/widgets/action_bar.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/async_list.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/features/notifications/application/notification_destination.dart';
import 'package:agrisync/features/notifications/application/notifications_controller.dart';
import 'package:agrisync/features/notifications/presentation/widgets/notification_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// What others did that affects you, and what is almost due, newest first.
class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final notifications = ref.watch(notificationsProvider);
    final actions = ref.watch(notificationActionsProvider);
    final controller = ref.read(notificationActionsProvider.notifier);
    final unread = notifications.value?.any((n) => !n.read) ?? false;

    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.notificationsTitle),
        actions: [
          IconButton(
            tooltip: l10n.notificationSettingsTitle,
            onPressed: () => unawaited(context.push('/notifications/settings')),
            icon: const Icon(Icons.settings_outlined),
          ),
        ],
      ),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (actions.failure case final failure?)
            Padding(
              padding: const EdgeInsets.all(Space.screen),
              child: FormErrors(messages: failure.messages(l10n)),
            ),
          Expanded(
            child: AsyncList<NotificationDto>(
              value: notifications,
              onRefresh: () {
                ref
                  ..invalidate(unreadCountProvider)
                  ..invalidate(notificationsProvider);
                return ref.read(notificationsProvider.future);
              },
              empty: EmptyState(
                icon: Icons.notifications_none,
                message: l10n.notificationsEmpty,
              ),
              footer: ref.read(notificationsProvider.notifier).hasOlder
                  ? Padding(
                      padding: const EdgeInsets.all(Space.screen),
                      child: AppButton.secondary(
                        label: l10n.notificationsOlder,
                        busy: actions.busy,
                        onPressed: controller.loadOlder,
                      ),
                    )
                  : null,
              groupBy: (n) => context.format.recentDay(n.createdAt),
              itemBuilder: (context, n) => _row(context, ref, n),
            ),
          ),
          if (unread)
            ActionBar(
              actions: [
                AppButton.secondary(
                  label: l10n.notificationsReadAll,
                  busy: actions.busy,
                  onPressed: controller.markAllRead,
                ),
              ],
            ),
        ],
      ),
    );
  }

  Widget _row(BuildContext context, WidgetRef ref, NotificationDto n) {
    final l10n = AppLocalizations.of(context);
    final text = notificationText(context, n);
    return ListRow(
      title: text.title,
      status: n.read
          ? null
          : StatusChip(label: l10n.notificationNew, tone: StatusTone.info),
      // The day is the heading above.
      lines: [text.body, context.format.time(n.createdAt)],
      onTap: () => _open(context, ref, n),
    );
  }

  void _open(BuildContext context, WidgetRef ref, NotificationDto n) {
    unawaited(ref.read(notificationsProvider.notifier).markRead(n));
    final role = ref.read(sessionProvider).value?.role;
    final to = role == null ? null : notificationDestination(n, role);
    if (to == null) return;
    to.lists.forEach(ref.invalidate);
    unawaited(context.push(to.path));
  }
}
