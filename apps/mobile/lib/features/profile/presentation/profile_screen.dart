import 'dart:async';

import 'package:agrisync/app/sign_out.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/action_bar.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/initials_avatar.dart';
import 'package:agrisync/core/widgets/list_heading.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/row_group.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Who is signed in, what they can change about it, and signing out.
class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final user = ref.watch(sessionProvider).value;
    // Only while signing out, as the router leaves.
    if (user == null) return const SizedBox.shrink();
    final muted = AppText.small.copyWith(color: context.colors.textMuted);

    return Scaffold(
      appBar: AppBar(title: Text(l10n.navProfile)),
      body: Column(
        children: [
          Expanded(
            child: ListView(
              children: [
                Padding(
                  padding: const EdgeInsets.all(Space.screen),
                  child: Column(
                    spacing: Space.xs,
                    children: [
                      InitialsAvatar(
                        firstName: user.firstName,
                        lastName: user.lastName,
                        size: Sizes.avatarLarge,
                      ),
                      Text(_roleName(user, l10n), style: muted),
                      const SizedBox(height: Space.sm),
                      Text(
                        '${user.firstName} ${user.lastName}',
                        style: AppText.title,
                        textAlign: TextAlign.center,
                      ),
                      Text(
                        user.email,
                        style: AppText.body,
                        textAlign: TextAlign.center,
                      ),
                    ],
                  ),
                ),
                ListHeading(l10n.profileAccountSection),
                RowGroup(
                  children: [
                    ListRow(
                      title: l10n.editProfile,
                      icon: Icons.edit_outlined,
                      onTap: () => unawaited(context.push('/profile/edit')),
                    ),
                  ],
                ),
                ListHeading(l10n.profileSecuritySection),
                RowGroup(
                  children: [
                    ListRow(
                      title: l10n.changePassword,
                      icon: Icons.lock_outlined,
                      onTap: () => unawaited(context.push('/profile/password')),
                    ),
                  ],
                ),
              ],
            ),
          ),
          ActionBar(
            actions: [
              AppButton.secondary(
                label: l10n.signOut,
                onPressed: () => unawaited(confirmSignOut(context, ref)),
              ),
            ],
          ),
        ],
      ),
    );
  }

  String _roleName(User user, AppLocalizations l10n) => switch (user.role) {
    Role.buyer => l10n.accountBuyer,
    Role.seller => l10n.accountSeller,
    Role.supplier => l10n.accountSupplier,
    Role.admin => l10n.accountAdmin,
    _ => user.role.toJson(),
  };
}
