import 'dart:async';

import 'package:agrisync/app/sign_out.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

/// Where there are no tabs: the saved sign-in couldn't be checked, or the
/// account works on the web portal only (admins).
class StartScreen extends ConsumerWidget {
  const StartScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.appName)),
      body: ref
          .watch(sessionProvider)
          .when(
            loading: LoadingRows.new,
            error: (error, _) => ErrorState(
              message: l10n.failureConnection,
              onRetry: () => ref.invalidate(sessionProvider),
            ),
            data: (user) => Padding(
              padding: const EdgeInsets.all(Space.screen),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: Space.lg,
                children: [
                  Text(l10n.adminUsePortal),
                  AppButton.secondary(
                    label: l10n.signOut,
                    onPressed: () => unawaited(confirmSignOut(context, ref)),
                  ),
                ],
              ),
            ),
          ),
    );
  }
}
