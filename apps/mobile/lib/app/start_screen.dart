import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Shown while the saved sign-in is checked, and to signed-in people until the
/// role tabs exist (roadmap task 1.3).
class StartScreen extends ConsumerWidget {
  const StartScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final session = ref.watch(sessionProvider);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.appName)),
      body: session.when(
        loading: LoadingRows.new,
        error: (error, _) => ErrorState(
          message: l10n.failureConnection,
          onRetry: () => ref.invalidate(sessionProvider),
        ),
        data: (user) => Padding(
          padding: const EdgeInsets.all(Space.screen),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: Space.md,
            children: [
              if (user != null)
                Text(
                  l10n.signedInAs(name: '${user.firstName} ${user.lastName}'),
                ),
              if (kDebugMode)
                AppButton.secondary(
                  label: 'Widget gallery',
                  onPressed: () => context.go('/gallery'),
                ),
              AppButton.secondary(
                label: l10n.signOut,
                onPressed: ref.read(sessionProvider.notifier).signOut,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
