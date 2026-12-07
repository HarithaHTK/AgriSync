import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/features/market/application/market_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Finds one need by its id and builds [builder] with it. Until then, or if it
/// isn't there, shows the loading, error or gone state.
///
/// A need that closes while the screen is open stays shown, so what was typed
/// and the server's reason for refusing it aren't lost.
class NeedLoader extends ConsumerStatefulWidget {
  const NeedLoader({required this.id, required this.builder, super.key});

  final String id;
  final Widget Function(BuildContext context, FeedPost post) builder;

  @override
  ConsumerState<NeedLoader> createState() => _NeedLoaderState();
}

class _NeedLoaderState extends ConsumerState<NeedLoader> {
  FeedPost? _post;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final needs = ref.watch(needsProvider);
    for (final post in needs.value ?? const <FeedPost>[]) {
      if (post.id == widget.id) _post = post;
    }
    if (_post case final post?) return widget.builder(context, post);

    return Scaffold(
      appBar: AppBar(title: Text(l10n.navMarket)),
      body: switch (needs) {
        AsyncValue(isLoading: true) => const LoadingRows(count: 2),
        AsyncValue(:final error?) => ErrorState(
          message: AppFailure.from(error).messages(l10n).join('\n'),
          onRetry: () => ref.invalidate(needsProvider),
        ),
        _ => EmptyState(
          message: l10n.needGone,
          actionLabel: l10n.backToMarket,
          onAction: () => context.go('/market'),
        ),
      },
    );
  }
}
