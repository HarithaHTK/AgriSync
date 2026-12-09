import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/widgets/item_loader.dart';
import 'package:agrisync/features/stock/application/stock_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

/// Builds [builder] with your lot that has [id], in stock or used up.
class LotLoader extends ConsumerWidget {
  const LotLoader({required this.id, required this.builder, super.key});

  final String id;
  final Widget Function(BuildContext context, StockLot lot) builder;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return ItemLoader<StockLot>(
      title: l10n.detailLot,
      items: ref.watch(lotListProvider(id)),
      matches: (lot) => lot.id == id,
      builder: builder,
      onRetry: () => ref
        ..invalidate(lotsProvider)
        ..invalidate(usedLotsProvider),
      goneMessage: l10n.lotGone,
      backLabel: l10n.backToStocks,
      listPath: '/stocks',
    );
  }
}
