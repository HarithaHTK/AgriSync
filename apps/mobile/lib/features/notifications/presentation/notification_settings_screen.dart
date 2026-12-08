import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/async_list.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/features/notifications/application/notification_settings_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

/// Which kinds of notification you want.
class NotificationSettingsScreen extends ConsumerWidget {
  const NotificationSettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final saving = ref.watch(notificationSwitchProvider);

    return Scaffold(
      appBar: AppBar(title: Text(l10n.notificationSettingsTitle)),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (saving.failure case final failure?)
            Padding(
              padding: const EdgeInsets.all(Space.screen),
              child: FormErrors(messages: failure.messages(l10n)),
            ),
          Expanded(
            child: AsyncList<NotificationSettingDto>(
              value: ref.watch(notificationSettingsProvider),
              onRefresh: () {
                ref.invalidate(notificationSettingsProvider);
                return ref.read(notificationSettingsProvider.future);
              },
              empty: EmptyState(message: l10n.notificationSettingsEmpty),
              itemBuilder: (context, setting) => _CategoryRow(
                setting: setting,
                onChanged: saving.busy
                    ? null
                    : (enabled) => unawaited(
                        ref
                            .read(notificationSwitchProvider.notifier)
                            .set(setting.category, enabled: enabled),
                      ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// One kind of notification, with its switch.
class _CategoryRow extends StatelessWidget {
  const _CategoryRow({required this.setting, required this.onChanged});

  final NotificationSettingDto setting;

  /// Null while a switch is being saved.
  final ValueChanged<bool>? onChanged;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final (title, detail) = _category(
      AppLocalizations.of(context),
      setting.category,
    );
    return Material(
      color: colors.surface,
      child: SwitchListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: Space.screen),
        title: Text(title, style: AppText.heading),
        subtitle: detail == null
            ? null
            : Text(
                detail,
                style: AppText.small.copyWith(color: colors.textMuted),
              ),
        value: setting.enabled,
        onChanged: onChanged,
      ),
    );
  }

  (String, String?) _category(
    AppLocalizations l10n,
    NotificationCategory category,
  ) => switch (category) {
    NotificationCategory.newRequest => (
      l10n.notificationCategoryNewRequest,
      l10n.notificationCategoryNewRequestDetail,
    ),
    NotificationCategory.answer => (
      l10n.notificationCategoryAnswer,
      l10n.notificationCategoryAnswerDetail,
    ),
    NotificationCategory.orderChange => (
      l10n.notificationCategoryOrderChange,
      l10n.notificationCategoryOrderChangeDetail,
    ),
    NotificationCategory.cropProblem => (
      l10n.notificationCategoryCropProblem,
      l10n.notificationCategoryCropProblemDetail,
    ),
    NotificationCategory.delivery => (
      l10n.notificationCategoryDelivery,
      l10n.notificationCategoryDeliveryDetail,
    ),
    NotificationCategory.reminder => (
      l10n.notificationCategoryReminder,
      l10n.notificationCategoryReminderDetail,
    ),
    // A kind added since this version of the app.
    _ => (category.toJson(), null),
  };
}
