fn main() {
    if let Err(err) = seprator_cli::run() {
        eprintln!("error: {err}");
        std::process::exit(1);
    }
}
