export default function FilePicker({ onSelect }) {

  const openPicker = async () => {

    const res = await fetch("/api/saas/graph-token");
    const data = await res.json();

    const options = {
      clientId: "599219ee-ef4c-48c4-843a-a7f06b7b85d1",
      action: "query",
      multiSelect: false,

      advanced: {
        accessToken: data.token,
        filter: ".xlsx"
      },

      success: function(files) {
        const file = files.value[0];
        onSelect(file);
      }
    };

    window.OneDrive.open(options);
  };

  return (
    <button
      onClick={openPicker}
      className="w-full bg-blue-600 text-white py-3 rounded-lg mb-3"
    >
      Select Excel File
    </button>
  );
}