var builder = DistributedApplication.CreateBuilder(args);

var dbPath = Path.Combine(Path.GetTempPath(), $"fig-e2e-{Guid.NewGuid():N}.db");
const string figApiUri = "https://localhost:7281";

var figApi = builder.AddDotnetProject("fig-api", "../../api/Fig.Api/Fig.Api.csproj")
    .WithHttpsEndpoint(7281, name: "fig-api-https")
    .WithEnvironment("ApiSettings__DbConnectionString",
        $"Data Source={dbPath};Version=3;New=True;Busy Timeout=5000")
    .WithEnvironment("ApiSettings__ForceAdminDefaultPasswordChange", "false")
    .WithEnvironment("ASPNETCORE_ENVIRONMENT", "Development");

var figWeb = builder.AddDotnetProject(
        "fig-web",
        "../../web/Fig.Web/Fig.Web.csproj",
        options => options.LaunchProfileName = "Fig.Web.E2E")
    .WithHttpsEndpoint(7148, name: "fig-web-https")
    .WaitFor(figApi);

builder.AddDotnetProject("aspnetapi-example", "../../../examples/Fig.Examples.AspNetApi/Fig.Examples.AspNetApi.csproj")
    .WithEnvironment("FIG_API_URI", figApiUri)
    .WithEnvironment("FIG_INSECURE_SSL", "1")
    .WaitFor(figApi);

builder.AddDotnetProject("displayscript-example", "../../../examples/Fig.Examples.DisplayScript/Fig.Examples.DisplayScript.csproj")
    .WithEnvironment("FIG_API_URI", figApiUri)
    .WithEnvironment("FIG_INSECURE_SSL", "1")
    .WaitFor(figApi);

builder.Build().Run();
