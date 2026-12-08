import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Finds one item of a list for a detail or form screen, so the screen can be
/// opened from an id alone. Until it's found, or if it isn't there, shows the
/// loading, error or gone state.
///
/// An item that leaves the list while the screen is open stays shown, so what
/// was typed and the server's reason for refusing it aren't lost.
class ItemLoader<T> extends StatefulWidget {
  const ItemLoader({
    required this.title,
    required this.items,
    required this.matches,
    required this.builder,
    required this.onRetry,
    required this.goneMessage,
    required this.backLabel,
    required this.listPath,
    super.key,
  });

  /// The app bar title while there is no item.
  final String title;

  final AsyncValue<List<T>> items;
  final bool Function(T item) matches;
  final Widget Function(BuildContext context, T item) builder;
  final VoidCallback onRetry;

  /// Shown when the list has no such item, with a way back.
  final String goneMessage;
  final String backLabel;

  /// Where "back" goes if there is no screen underneath.
  final String listPath;

  @override
  State<ItemLoader<T>> createState() => _ItemLoaderState<T>();
}

class _ItemLoaderState<T> extends State<ItemLoader<T>> {
  T? _item;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    for (final item in widget.items.value ?? <T>[]) {
      if (widget.matches(item)) _item = item;
    }
    if (_item case final item?) return widget.builder(context, item);

    return Scaffold(
      appBar: AppBar(title: Text(widget.title)),
      body: switch (widget.items) {
        AsyncValue(isLoading: true) => const LoadingRows(count: 2),
        AsyncValue(:final error?) => ErrorState(
          message: AppFailure.from(error).messages(l10n).join('\n'),
          onRetry: widget.onRetry,
        ),
        _ => EmptyState(
          message: widget.goneMessage,
          actionLabel: widget.backLabel,
          onAction: () =>
              context.canPop() ? context.pop() : context.go(widget.listPath),
        ),
      },
    );
  }
}
