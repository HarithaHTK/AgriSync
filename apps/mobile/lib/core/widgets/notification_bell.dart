import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:material_ui/material_ui.dart';

/// Opens the notifications, and shows how many are unread.
class NotificationBell extends StatelessWidget {
  const NotificationBell({
    required this.unread,
    required this.onPressed,
    super.key,
  });

  final int unread;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return IconButton(
      tooltip: unread == 0
          ? l10n.notificationsTitle
          : l10n.notificationsUnread(count: unread),
      onPressed: onPressed,
      icon: Badge(
        isLabelVisible: unread > 0,
        label: Text(unread > 99 ? l10n.notificationsManyUnread : '$unread'),
        child: const Icon(Icons.notifications_outlined),
      ),
    );
  }
}
