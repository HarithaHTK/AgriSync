import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/brand_header.dart';
import 'package:material_ui/material_ui.dart';

/// The card of the sign-in and register screens, like the web portal's: small
/// logo, title, then the form.
class AuthCard extends StatelessWidget {
  const AuthCard({required this.title, required this.children, super.key});

  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(Space.screen),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 460),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(Space.xl),
                  child: AutofillGroup(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      spacing: Space.lg,
                      children: [
                        const BrandLogo(maxWidth: 180),
                        Text(
                          title,
                          textAlign: TextAlign.center,
                          style: AppText.title,
                        ),
                        ...children,
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// "Don't have an account? Sign up": a question and the link that answers it.
class AuthSwitch extends StatelessWidget {
  const AuthSwitch({
    required this.question,
    required this.link,
    required this.onPressed,
    super.key,
  });

  final String question;
  final String link;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      alignment: WrapAlignment.center,
      crossAxisAlignment: WrapCrossAlignment.center,
      spacing: Space.xs,
      children: [
        Text(question),
        TextButton(onPressed: onPressed, child: Text(link)),
      ],
    );
  }
}
