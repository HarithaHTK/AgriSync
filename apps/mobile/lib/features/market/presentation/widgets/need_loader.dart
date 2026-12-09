import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/widgets/item_loader.dart';
import 'package:agrisync/features/market/application/market_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

/// Builds [builder] with the need that has [id].
class NeedLoader extends ConsumerWidget {
  const NeedLoader({required this.id, required this.builder, super.key});

  final String id;
  final Widget Function(BuildContext context, FeedPost post) builder;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return ItemLoader<FeedPost>(
      title: l10n.detailNeed,
      items: ref.watch(needsProvider),
      matches: (post) => post.id == id,
      builder: builder,
      onRetry: () => ref.invalidate(needsProvider),
      goneMessage: l10n.needGone,
      backLabel: l10n.backToMarket,
      listPath: '/market',
    );
  }
}
